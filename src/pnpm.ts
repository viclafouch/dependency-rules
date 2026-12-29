import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { listAsked, readCommandName, readParentCommand } from './command.ts'
import {
  type Dependency,
  matchIsOptionalPeer,
  readDependencies
} from './dependencies.ts'
import { createRefusalError, type Refusal } from './find-refusals.ts'
import { findProjectDir } from './load-rules.ts'
import { matchIsRecord, readManifest } from './manifest.ts'
import { resolveOwnName } from './own-name.ts'
import { refuseNew } from './refuse.ts'
import { matchIsPackageName } from './specifier.ts'

type Lockfile = {
  overrides?: Readonly<Record<string, string>>
  importers?: Readonly<Record<string, Readonly<Record<string, unknown>>>>
}

type PreResolutionParams = {
  lockfileDir: string
  wantedLockfile?: Lockfile | null
}

resolveOwnName()

type Start = {
  lockfileDir: string
  lockfileBefore: Lockfile
  entriesByFolder: ReadonlyMap<string, ReadonlySet<string>>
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

const NO_COMMAND: ReturnType<typeof readPnpmCommand> = { args: [], asked: [] }

type WrittenByPnpmParams = {
  folder: string
  overrides: Lockfile['overrides']
  args: readonly string[]
  askedNames: ReadonlySet<string>
}

const createWrittenByPnpmMatcher = ({
  folder,
  overrides = {},
  args,
  askedNames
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

  return ({ alias, name, specifier }: Dependency) => {
    const nameInManifest = lines.get(alias)

    return nameInManifest === undefined
      ? Object.hasOwn(peers, alias) &&
          matchIsOptionalPeer(manifest, alias) &&
          !askedNames.has(name) &&
          !(specifier.includes('/') && args.includes(specifier))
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

export const hooks = {
  preResolution: ({ lockfileDir, wantedLockfile }: PreResolutionParams) => {
    const importers = ['.', ...Object.keys(wantedLockfile?.importers ?? {})]
    start = {
      lockfileDir,
      lockfileBefore: structuredClone(wantedLockfile ?? {}),
      entriesByFolder: new Map(
        importers.map((importer) => {
          const folder = join(lockfileDir, importer)

          return [folder, new Set(listEntries(join(folder, 'node_modules')))]
        })
      )
    }
  },
  afterAllResolved: async (lockfile: Lockfile) => {
    if (start === null) {
      console.warn(
        'plutot cannot check this install. It needs pnpm 12.16 or later, or pnpm 10.20 or 11 with one lockfile for the whole workspace. `plutot check` works everywhere.'
      )

      return lockfile
    }

    const { lockfileDir, lockfileBefore } = start
    const projectDir = findProjectDir(lockfileDir)
    const readImporters = (
      { importers = {}, overrides }: Lockfile,
      { args, asked } = NO_COMMAND
    ) => {
      return Object.entries(importers).flatMap(([importer, manifest]) => {
        const folder = join(lockfileDir, importer)
        const workspace = toWorkspace(projectDir, folder)
        const askedNames = asked
          .filter((dependency) => {
            return dependency.workspace === workspace
          })
          .map(({ name }) => {
            return name
          })
        const matchIsWrittenByPnpm = createWrittenByPnpmMatcher({
          folder,
          overrides,
          args,
          askedNames: new Set(askedNames)
        })

        return readDependencies(manifest, workspace).filter((dependency) => {
          return !matchIsWrittenByPnpm(dependency)
        })
      })
    }
    const workspaces = Object.keys(lockfile.importers ?? {}).map((importer) => {
      return toWorkspace(projectDir, join(lockfileDir, importer))
    })
    const refusals = await refuseNew({
      dependencies: readImporters(
        lockfile,
        readPnpmCommand(projectDir, workspaces)
      ),
      projectDir,
      readLocked: async () => {
        return readImporters(lockfileBefore)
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
}
