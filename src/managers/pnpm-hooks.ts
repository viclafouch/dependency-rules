import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import {
  type Dependency,
  matchIsOptionalPeer,
  readDependencies
} from '#src/project/dependencies.ts'
import { findProjectDir } from '#src/project/find-folders.ts'
import { type Committed, readCommitted } from '#src/project/history.ts'
import { matchIsRecord, readManifest } from '#src/project/manifest.ts'
import { matchIsPackageName } from '#src/project/specifier.ts'
import { createRefusalError, type Refusal } from '#src/rules/find-refusals.ts'
import { refuseNew } from '#src/rules/refuse.ts'
import { listAsked, readCommandName, readParentCommand } from './command.ts'
import { resolveOwnName } from './own-name.ts'
import { leaveProof } from './proof.ts'

export type Lockfile = {
  overrides?: Readonly<Record<string, string>>
  importers?: Readonly<Record<string, Readonly<Record<string, unknown>>>>
}

export type PreResolutionParams = {
  lockfileDir: string
  wantedLockfile?: Lockfile | null
}

resolveOwnName()

type Start = {
  lockfileDir: string
  lockfileBefore: Lockfile
  entriesByFolder: ReadonlyMap<string, ReadonlySet<string>>
  projectDir: string
  committed: Promise<Committed>
}

let start: Start | null = null

const toWorkspace = (projectDir: string, importerDir: string) => {
  return relative(projectDir, importerDir).replaceAll('\\', '/') || '.'
}

const readPnpmCommand = (projectDir: string, workspaces: readonly string[]) => {
  const ownArgs = process.argv.slice(2)
  const args = (ownArgs.length > 0 ? ownArgs : readParentCommand()).map(
    (argument) => {
      return argument === '-w' || argument === '--workspace-root'
        ? `--prefix=${projectDir}`
        : argument
    }
  )

  const asked = listAsked({
    command: readCommandName(args),
    args,
    shellDir: process.cwd(),
    projectDir,
    workspaces
  })

  return { args, asked }
}

type Command = ReturnType<typeof readPnpmCommand>

const readNoCommand = (): Command => {
  return { args: [], asked: [] }
}

type WrittenByPnpmParams = {
  folder: string
  overrides: Lockfile['overrides']
  readCommand: () => Command
}

const createWrittenByPnpmMatcher = ({
  folder,
  overrides = {},
  readCommand
}: WrittenByPnpmParams) => {
  const path = join(folder, 'package.json')
  const manifest = existsSync(path) ? readManifest(path) : {}
  const peers = matchIsRecord(manifest.peerDependencies)
    ? manifest.peerDependencies
    : {}
  const lines = new Map(
    readDependencies(manifest, '.').map(({ alias, name }) => {
      return [alias, name]
    })
  )
  const overridden = new Set(
    Object.values(overrides).filter((specifier) => {
      return !specifier.startsWith('catalog:')
    })
  )

  const matchIsAsked = ({ name, workspace, specifier }: Dependency) => {
    const { args, asked } = readCommand()

    return (
      (specifier.includes('/') && args.includes(specifier)) ||
      asked.some((dependency) => {
        return dependency.name === name && dependency.workspace === workspace
      })
    )
  }

  return (dependency: Dependency) => {
    const { alias, name, specifier } = dependency
    const nameInManifest = lines.get(alias)

    return nameInManifest === undefined
      ? Object.hasOwn(peers, alias) &&
          matchIsOptionalPeer(manifest, alias) &&
          !matchIsAsked(dependency)
      : nameInManifest !== name && overridden.has(specifier)
  }
}

const listEntries = (nodeModules: string) => {
  if (!existsSync(nodeModules)) {
    return []
  }

  return readdirSync(nodeModules, { withFileTypes: true }).flatMap((entry) => {
    return entry.name.startsWith('@') && entry.isDirectory()
      ? readdirSync(join(nodeModules, entry.name)).map((name) => {
          return `${entry.name}/${name}`.toLowerCase()
        })
      : [entry.name.toLowerCase()]
  })
}

const removeWhatThisInstallMade = (
  { alias, workspace }: Refusal,
  projectDir: string,
  { lockfileDir, entriesByFolder }: Start
) => {
  if (!matchIsPackageName(alias)) {
    return
  }

  for (const folder of [join(projectDir, workspace), lockfileDir]) {
    const entries = entriesByFolder.get(folder)

    const [scope = ''] = alias.split('/')
    const isNew =
      entries !== undefined &&
      !entries.has(alias.toLowerCase()) &&
      !entries.has(scope.toLowerCase())

    if (isNew) {
      rmSync(join(folder, 'node_modules', alias), {
        force: true,
        recursive: true
      })
    }
  }
}

export const rememberInstall = ({
  lockfileDir,
  wantedLockfile
}: PreResolutionParams) => {
  leaveProof()
  const importers = ['.', ...Object.keys(wantedLockfile?.importers ?? {})]
  const projectDir = findProjectDir(lockfileDir)
  const workspaces = importers.map((importer) => {
    return toWorkspace(projectDir, join(lockfileDir, importer))
  })
  start = {
    lockfileDir,
    projectDir,
    committed: readCommitted(projectDir, [...new Set(workspaces)]),
    lockfileBefore: structuredClone(wantedLockfile ?? {}),
    entriesByFolder: new Map(
      importers.map((importer) => {
        const folder = join(lockfileDir, importer)

        return [folder, new Set(listEntries(join(folder, 'node_modules')))]
      })
    )
  }
}

const checkInstall = async (lockfile: Lockfile) => {
  if (start === null) {
    console.warn(
      'plutot cannot check this install. It needs pnpm 12.16 or later, or pnpm 10.20 or 11 with one lockfile for the whole workspace. `plutot check` works everywhere.'
    )

    return lockfile
  }

  const { lockfileDir, lockfileBefore, projectDir, committed } = start
  const readImporters = (
    { importers = {}, overrides }: Lockfile,
    readCommand: () => Command
  ) => {
    return Object.entries(importers).flatMap(([importer, manifest]) => {
      const folder = join(lockfileDir, importer)
      const matchIsWrittenByPnpm = createWrittenByPnpmMatcher({
        folder,
        overrides,
        readCommand
      })

      return readDependencies(manifest, toWorkspace(projectDir, folder)).filter(
        (dependency) => {
          return !matchIsWrittenByPnpm(dependency)
        }
      )
    })
  }
  const workspaces = Object.keys(lockfile.importers ?? {}).map((importer) => {
    return toWorkspace(projectDir, join(lockfileDir, importer))
  })
  let command: Command | null = null
  const readCommandOnce = () => {
    command ??= readPnpmCommand(projectDir, workspaces)

    return command
  }
  const refusals = await refuseNew({
    dependencies: readImporters(lockfile, readCommandOnce),
    projectDir,
    committed,
    readLocked: async () => {
      return readImporters(lockfileBefore, readNoCommand)
    }
  })

  for (const refusal of refusals) {
    removeWhatThisInstallMade(refusal, projectDir, start)
  }

  if (refusals.length > 0) {
    throw createRefusalError(refusals)
  }

  return lockfile
}

export const refuseInstall = async (lockfile: Lockfile) => {
  try {
    return await checkInstall(lockfile)
  } catch (error) {
    if (error instanceof Error) {
      error.stack = error.message
    }

    throw error
  }
}
