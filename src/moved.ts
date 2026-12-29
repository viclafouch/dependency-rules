import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { type Dependency, readDependencies } from './dependencies.ts'
import { git, readRevisions } from './git.ts'
import { findRepositoryDir } from './load-rules.ts'
import { parseTolerantly } from './manifest.ts'

type Line = Dependency & { owner: unknown }

type Departure = Line & { isFileGone: boolean }

const readFile = (path: string) => {
  return existsSync(path) ? readFileSync(path, 'utf8') : null
}

const matchIsSameLine = (
  { alias, name, specifier }: Dependency,
  other: Dependency
) => {
  return (
    name === other.name ||
    (specifier.startsWith('catalog:') &&
      specifier === other.specifier &&
      alias === other.alias)
  )
}

const listDepartures = async (
  projectDir: string,
  commit: string,
  arrivals: readonly Dependency[]
) => {
  const repositoryDir = findRepositoryDir(projectDir)
  const files = await git(projectDir, [
    'ls-tree',
    '-rz',
    '--full-tree',
    '--name-only',
    commit
  ])
  const paths = files
    .toString()
    .split('\0')
    .filter((path) => {
      return basename(path) === 'package.json'
    })
  const committed = await readRevisions(
    projectDir,
    paths.map((path) => {
      return `${commit}:${path}`
    })
  )

  return committed.flatMap(({ text }, index): Departure[] => {
    const canNameOne = arrivals.some(({ alias, name }) => {
      return text?.includes(alias) === true || text?.includes(name) === true
    })

    if (!canNameOne) {
      return []
    }

    const manifest = parseTolerantly(text)
    const textNow = readFile(join(repositoryDir, paths[index] ?? ''))
    const linesNow = readDependencies(parseTolerantly(textNow), '.')

    return readDependencies(manifest, '.')
      .filter((line) => {
        return !linesNow.some((lineNow) => {
          return matchIsSameLine(line, lineNow)
        })
      })
      .map((line) => {
        return { ...line, owner: manifest.name, isFileGone: textNow === null }
      })
  })
}

const matchHasSameOwner = (arrival: Line, departure: Departure) => {
  return arrival.owner === departure.owner
}

const matchIsFileStillThere = (_arrival: Line, { isFileGone }: Departure) => {
  return !isFileGone
}

const toKey = ({ workspace, name }: Dependency) => {
  return `${workspace}>${name}`
}

export const dropMoved = async (
  arrivals: readonly Dependency[],
  projectDir: string,
  commit: string
) => {
  const departures = new Set(await listDepartures(projectDir, commit, arrivals))
  const moved = new Set<string>()
  for (const matchCanBeItsOrigin of [
    matchHasSameOwner,
    matchIsFileStillThere
  ]) {
    for (const arrival of arrivals) {
      const path = join(projectDir, arrival.workspace, 'package.json')
      const line = { ...arrival, owner: parseTolerantly(readFile(path)).name }
      const departure = [...departures].find((candidate) => {
        return (
          matchIsSameLine(arrival, candidate) &&
          matchCanBeItsOrigin(line, candidate)
        )
      })

      if (departure !== undefined && !moved.has(toKey(arrival))) {
        departures.delete(departure)
        moved.add(toKey(arrival))
      }
    }
  }

  return arrivals.filter((arrival) => {
    return !moved.has(toKey(arrival))
  })
}
