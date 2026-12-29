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
    ['grep', '-lzaF', '--full-name', '-f', '-', commit, '--', EVERY_MANIFEST],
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

const countShared = (arrival: Arrival, departure: Departure) => {
  return arrival.neighbours.intersection(departure.neighbours).size
}

const pairWith = (
  departure: Departure,
  arrivals: ReadonlySet<Arrival>
): Arrival | undefined => {
  const candidates = [...arrivals].filter(({ dependency }) => {
    return matchIsSameLine(dependency, departure)
  })
  const sameOwner = candidates.find(({ owner }) => {
    return owner !== undefined && owner === departure.owner
  })
  const others = candidates.filter(({ owner }) => {
    return !departure.isFileGone || owner === departure.owner
  })

  return (
    sameOwner ??
    others.toSorted((one, other) => {
      return countShared(other, departure) - countShared(one, departure)
    })[0]
  )
}

export const dropMoved = async (
  dependencies: readonly Dependency[],
  projectDir: string,
  commit: string
) => {
  const departures = await listDepartures(projectDir, commit, dependencies)
  const byWorkspace = Map.groupBy(dependencies, ({ workspace }) => {
    return workspace
  })
  const arrivals = new Set(
    [...byWorkspace].flatMap(([workspace, lines]) => {
      const path = join(projectDir, workspace, 'package.json')
      const owner = describeOwner(readNow(path)?.manifest ?? {})

      return lines.map((dependency) => {
        return { ...owner, dependency }
      })
    })
  )
  const owners = new Set(
    [...arrivals].map(({ owner }) => {
      return owner
    })
  )
  const surestFirst = departures.toSorted((one, other) => {
    return Number(owners.has(other.owner)) - Number(owners.has(one.owner))
  })

  for (const departure of surestFirst) {
    const pair = pairWith(departure, arrivals)

    for (const arrival of arrivals) {
      const isPaired =
        arrival.dependency.workspace === pair?.dependency.workspace &&
        arrival.dependency.name === pair.dependency.name

      if (isPaired) {
        arrivals.delete(arrival)
      }
    }
  }

  return [...arrivals].map(({ dependency }) => {
    return dependency
  })
}
