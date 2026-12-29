import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { it } from 'vitest'
import { startRegistry } from './registry.ts'
import { run, type RunParams, type Sandbox } from './run.ts'
import { createTemporaryFolder } from './temporary-folder.ts'

export const CLI = join(import.meta.dirname, '../dist/cli.mjs')

export const RULES = `import { defineConfig } from 'plutot'

export default defineConfig({
  extends: ['recommended', 'opinionated'],
  rules: {
    'tailwind-merge': { allowIn: ['apps/mobile'] }
  }
})
`
const NO_RULES = 'export default { rules: {} }'

type Manager = {
  name: string
  workspaceFile: string | null
  ciInstall: string
}

export const MANAGERS = {
  npm: { name: 'npm', workspaceFile: null, ciInstall: 'npm ci' },
  pnpm: {
    name: 'pnpm',
    workspaceFile: 'pnpm-workspace.yaml',
    ciInstall: 'pnpm install'
  },
  bun: {
    name: 'bun',
    workspaceFile: null,
    ciInstall: 'bun install --frozen-lockfile'
  },
  aube: {
    name: 'aube',
    workspaceFile: 'aube-workspace.yaml',
    ciInstall: 'aube install --frozen-lockfile'
  }
} as const satisfies Record<string, Manager>

type Files = Readonly<Record<string, string>>

const writeFiles = (folder: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true })
    writeFileSync(join(folder, path), content)
  }
}

const createManifest = (name: string, fields: object = {}) => {
  return JSON.stringify({ name, private: true, ...fields })
}

export const createWebManifest = (dependencies: Files) => {
  return createManifest('web', { dependencies })
}

const createProject = (path: string, sandbox: Sandbox) => {
  const runHere = async (
    command: string,
    options: Partial<Pick<RunParams, 'cwd' | 'isCi'>> = {}
  ) => {
    return run({
      command,
      sandbox,
      isCi: options.isCi ?? false,
      cwd: join(path, options.cwd ?? '.')
    })
  }

  const commit = async () => {
    await runHere(
      'git add -A && git -c user.name=t -c user.email=t@t.t commit -qm change'
    )
  }

  return {
    path,
    run: runHere,
    commit,
    write: (files: Files) => {
      writeFiles(path, files)
    },
    remove: (file: string) => {
      rmSync(join(path, file), { recursive: true })
    },
    canWebImport: async (dependency: string) => {
      const { hasSucceeded } = await runHere(
        `node -e "import('${dependency}').catch(() => process.exit(1))"`,
        { cwd: 'apps/web' }
      )

      return hasSucceeded
    },
    commitOldMoment: async (manager: string) => {
      writeFiles(path, { 'plutot.config.ts': NO_RULES })
      const { hasSucceeded, output } = await runHere(`${manager} add moment`, {
        cwd: 'apps/web'
      })

      if (!hasSucceeded) {
        throw new Error(output)
      }

      writeFiles(path, { 'plutot.config.ts': RULES })
      await commit()
    }
  }
}

type SandboxOptions = { settings?: string; hasRules?: boolean }

export const createSandbox = async (
  { name, workspaceFile }: Manager,
  { settings = '', hasRules = true }: SandboxOptions = {}
) => {
  const folder = createTemporaryFolder()
  const { url, close: closeRegistry } = await startRegistry(folder)
  const close = () => {
    closeRegistry()
    rmSync(folder, { recursive: true, force: true })
  }

  const sandbox = { folder, registry: url }
  const template = createProject(join(folder, 'template'), sandbox)
  template.write({
    ...(workspaceFile === null
      ? {}
      : { [workspaceFile]: `packages:\n  - apps/*\n${settings}` }),
    '.gitignore': 'node_modules\n',
    'package.json': createManifest('root', {
      type: 'module',
      workspaces: ['apps/*']
    }),
    'apps/mobile/package.json': createManifest('mobile'),
    'apps/web/package.json': createWebManifest({ ms: '^2.0.0' }),
    'plutot.config.ts': RULES
  })
  const { hasSucceeded, output } = await template.run(
    `git init -q && ${name} install${hasRules ? ` && node ${CLI} init` : ''}`
  )

  if (!hasSucceeded) {
    close()

    throw new Error(output)
  }

  await template.commit()

  return {
    folder,
    copyTemplate: (title: string) => {
      const path = join(folder, title)
      cpSync(template.path, path, { recursive: true, verbatimSymlinks: true })

      return createProject(path, sandbox)
    },
    openProject: (title: string) => {
      return createProject(join(folder, title), sandbox)
    },
    close
  }
}

export const createSandboxTest = (
  manager: Manager,
  options: SandboxOptions = {}
) => {
  return it
    .extend('options', { scope: 'file' }, () => {
      return options
    })
    .extend(
      'sandbox',
      { scope: 'file' },
      async ({ options: sandboxOptions }, { onCleanup }) => {
        const sandbox = await createSandbox(manager, sandboxOptions)
        onCleanup(sandbox.close)

        return sandbox
      }
    )
}
