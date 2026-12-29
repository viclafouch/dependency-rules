import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { type Dependency, readDependencies } from './dependencies.ts'
import { git, readRevisions } from './git.ts'
import { findRepositoryDir } from './load-rules.ts'
import { parseTolerantly, readManifest } from './manifest.ts'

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
  projectDir: string,
  commit: string,
  arrivals: readonly Dependency[]
) => {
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
    const linesNow = readDependencies(now.manifest, '.')
    const left = readDependencies(manifest, '.').filter((line) => {
      return !linesNow.some((lineNow) => {
        return matchIsSameLine(line, lineNow)
      })
    })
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

const toKeys = ({ alias, name, specifier }: Dependency) => {
  return specifier.startsWith('catalog:')
    ? [name, `${alias}@${specifier}`]
    : [name]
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
  projectDir: string,
  commit: string
) => {
  const found = await listDepartures(projectDir, commit, dependencies)
  const departures = new Set(
    found.toSorted((one, other) => {
      return Number(other.isFileGone) - Number(one.isFileGone)
    })
  )
  const byKey = Map.groupBy(
    listArrivals(dependencies, projectDir).flatMap((arrival) => {
      return toKeys(arrival.dependency).map((key) => {
        return { key, arrival }
      })
    }),
    ({ key }) => {
      return key
    }
  )

  const moved = new Set<string>()

  for (const findOrigin of [findSameOwner, findClosest]) {
    for (const departure of departures) {
      const candidates = toKeys(departure)
        .flatMap((key) => {
          return byKey.get(key) ?? []
        })
        .flatMap(({ arrival }) => {
          return moved.has(toLine(arrival)) ? [] : [arrival]
        })
      const arrival = findOrigin(departure, candidates)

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
