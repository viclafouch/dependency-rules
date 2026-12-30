import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  type Dependency,
  readDependencies,
  type ReadCatalogVersion
} from './dependencies.ts'
import { findRepositoryDir } from './find-folders.ts'
import { git, readRevisions } from './git.ts'
import { parseTolerantly, readManifest } from './manifest.ts'
import { readCatalogs } from './workspaces.ts'

export const EVERY_MANIFEST = ':(top,glob)**/package.json'

type Manifest = ReturnType<typeof parseTolerantly>

type Departure = Dependency & {
  path: string
  isFileGone: boolean
  owner: unknown
  neighbours: ReadonlySet<string>
}

type Arrival = Pick<Departure, 'owner' | 'neighbours'> & {
  dependency: Dependency
}

type LastCommit = {
  projectDir: string
  commit: string
  readCommittedVersion: ReadCatalogVersion | null
}

const describeOwner = (manifest: Manifest) => {
  return {
    owner: manifest.name,
    neighbours: new Set(
      readDependencies(manifest, '.').map(({ name }) => {
        return name
      })
    )
  }
}

const matchIsSameLine = (line: Dependency, other: Dependency) => {
  return (
    line.name === other.name ||
    (line.specifier.startsWith('catalog:') &&
      line.specifier === other.specifier &&
      line.alias === other.alias)
  )
}

const listManifestsThatName = async (
  projectDir: string,
  commit: string,
  arrivals: readonly Dependency[]
) => {
  const words = arrivals.flatMap(({ alias, name }) => {
    return [alias, name]
  })
  const files = await git(
    projectDir,
    [
      'grep',
      '-lzaF',
      '--no-color',
      '--full-name',
      '-f',
      '-',
      commit,
      '--',
      EVERY_MANIFEST
    ],
    { input: [...new Set(words)].join('\n') }
  )

  return files.toString().split('\0').filter(Boolean)
}

export const listCommittedNames = async (
  dependencies: readonly Dependency[],
  { projectDir, commit, readCommittedVersion }: LastCommit
) => {
  const manifests = await readRevisions(
    projectDir,
    await listManifestsThatName(projectDir, commit, dependencies)
  )

  return manifests.flatMap(({ text }) => {
    return readDependencies(
      parseTolerantly(text),
      '.',
      readCommittedVersion ?? undefined
    ).map(({ name }) => {
      return name
    })
  })
}

const readNow = (path: string) => {
  if (!existsSync(path)) {
    return { isFileGone: true, manifest: {} }
  }

  try {
    return { isFileGone: false, manifest: readManifest(path) }
  } catch {
    return null
  }
}

const listHiddenBySparseCheckout = async (projectDir: string) => {
  const files = await git(projectDir, [
    'ls-files',
    '-tz',
    '--full-name',
    '--',
    EVERY_MANIFEST
  ])

  return new Set(
    files
      .toString()
      .split('\0')
      .flatMap((line) => {
        return line.startsWith('S ') ? [line.slice(2)] : []
      })
  )
}

const listDepartures = async (
  { projectDir, commit, readCommittedVersion }: LastCommit,
  arrivals: readonly Dependency[]
) => {
  const readVersionNow = await readCatalogs(projectDir)
  const readVersionThen: ReadCatalogVersion = (name, catalogName) => {
    return (
      readCommittedVersion?.(name, catalogName) ||
      readVersionNow(name, catalogName)
    )
  }
  const repositoryDir = findRepositoryDir(projectDir)
  const committed = await readRevisions(
    projectDir,
    await listManifestsThatName(projectDir, commit, arrivals)
  )
  const departures = committed.flatMap(({ revision, text }): Departure[] => {
    const path = revision.slice(commit.length + 1)
    const now = readNow(join(repositoryDir, path))

    if (now === null) {
      return []
    }

    const manifest = parseTolerantly(text)
    const linesNow = readDependencies(now.manifest, '.', readVersionNow)
    const left = readDependencies(manifest, '.', readVersionThen).filter(
      (line) => {
        return !linesNow.some((lineNow) => {
          return matchIsSameLine(line, lineNow)
        })
      }
    )
    const byName = new Map(
      left.map((line) => {
        return [line.name, line]
      })
    )

    const shared = {
      ...describeOwner(manifest),
      path,
      isFileGone: now.isFileGone
    }

    return [...byName.values()].map((line) => {
      return { ...line, ...shared }
    })
  })
  const hidden = departures.some(({ isFileGone }) => {
    return isFileGone
  })
    ? await listHiddenBySparseCheckout(projectDir)
    : new Set()

  return departures.filter(({ path }) => {
    return !hidden.has(path)
  })
}

const findSameOwner = (
  { owner }: Departure,
  candidates: readonly Arrival[]
) => {
  return candidates.find((candidate) => {
    return owner !== undefined && candidate.owner === owner
  })
}

const countShared = (arrival: Arrival, departure: Departure) => {
  return arrival.neighbours.intersection(departure.neighbours).size
}

const findClosest = (
  departure: Departure,
  candidates: readonly Arrival[]
): Arrival | undefined => {
  return candidates
    .filter(({ owner }) => {
      return !departure.isFileGone || owner === departure.owner
    })
    .toSorted((one, other) => {
      return countShared(other, departure) - countShared(one, departure)
    })[0]
}

const listArrivals = (
  dependencies: readonly Dependency[],
  projectDir: string
): Arrival[] => {
  const byWorkspace = Map.groupBy(dependencies, ({ workspace }) => {
    return workspace
  })

  return [...byWorkspace].flatMap(([workspace, lines]) => {
    const path = join(projectDir, workspace, 'package.json')
    const owner = describeOwner(readNow(path)?.manifest ?? {})

    return lines.map((dependency) => {
      return { ...owner, dependency }
    })
  })
}

const toLine = ({ dependency: { workspace, name } }: Arrival) => {
  return `${workspace}>${name}`
}

export const dropMoved = async (
  dependencies: readonly Dependency[],
  lastCommit: LastCommit
) => {
  const found = await listDepartures(lastCommit, dependencies)
  const departures = new Set(
    found.toSorted((one, other) => {
      return Number(other.isFileGone) - Number(one.isFileGone)
    })
  )
  const byName = Map.groupBy(
    listArrivals(dependencies, lastCommit.projectDir),
    ({ dependency }) => {
      return dependency.name
    }
  )

  const moved = new Set<string>()

  for (const findOrigin of [findSameOwner, findClosest]) {
    for (const departure of departures) {
      const candidates = byName.get(departure.name) ?? []
      const arrival = findOrigin(
        departure,
        candidates.filter((candidate) => {
          return !moved.has(toLine(candidate))
        })
      )

      if (arrival !== undefined) {
        departures.delete(departure)
        moved.add(toLine(arrival))
      }
    }
  }

  return dependencies.filter(({ workspace, name }) => {
    return !moved.has(`${workspace}>${name}`)
  })
}
