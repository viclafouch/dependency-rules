import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  type Dependency,
  listDependencies
} from '../src/project/dependencies.ts'
import { keepNew, readCommitted } from '../src/project/history.ts'
import { readLockedDependencies } from '../src/project/locked.ts'
import { createTestFolder, writeFiles } from './helpers/temporary-folder.ts'

const listNames = async (files: Readonly<Record<string, string>>) => {
  const { dependencies } = await listDependencies(createTestFolder(files))

  return dependencies.map(({ name, workspace }) => {
    return `${workspace}: ${name}`
  })
}

const listNew = async (
  dependencies: readonly Dependency[],
  projectDir: string
) => {
  const workspaces = dependencies.map(({ workspace }) => {
    return workspace
  })

  return keepNew({
    dependencies,
    projectDir,
    committed: readCommitted(projectDir, workspaces),
    readLocked: async () => {
      return []
    }
  })
}

const createYaml = (specifier: string) => {
  return `packages: ['apps/*']\ncatalog: { dates: '${specifier}' }`
}

const git = (folder: string, args: readonly string[]) => {
  execFileSync(
    'git',
    ['-c', 'user.name=t', '-c', 'user.email=t@t.t', ...args],
    { cwd: folder, stdio: 'ignore' }
  )
}

describe(listDependencies, () => {
  it.each([
    [
      'the four sections, except an optional peer',
      {
        'package.json': `\uFEFF${JSON.stringify({
          dependencies: { a: '1' },
          devDependencies: { b: null },
          optionalDependencies: { c: 'npm:@scope/real@^2' },
          peerDependencies: { d: 'workspace:*', e: '1' },
          peerDependenciesMeta: { e: { optional: true } }
        })}`
      },
      ['.: a', '.: b', '.: @scope/real', '.: d']
    ],
    [
      'the workspaces and the catalogs of a YAML file',
      {
        'package.json': '{}',
        'pnpm-workspace.yaml':
          "packages: ['apps/*', '!apps/old']\ncatalog:\n  mode: strict\n  entries: { dates: 'npm:moment@2' }\ncatalogs:\n  next: { state: 'npm:zustand@5' }\n",
        'apps/café/package.json':
          '{"dependencies":{"dates":"catalog:","state":"catalog:next"}}',
        'apps/old/package.json': '{ broken'
      },
      ['apps/café: moment', 'apps/café: zustand']
    ],
    [
      'the workspaces and the catalog of Bun',
      {
        'package.json':
          '{"workspaces":{"packages":["libs/*"],"catalog":{"dates":"npm:moment"}}}',
        'libs/a/package.json': '{"dependencies":{"dates":"catalog:"}}'
      },
      ['libs/a: moment']
    ],
    [
      'a version behind npm:',
      {
        'package.json':
          '{"dependencies":{"moment":"npm:2.0.0","dayjs":"npm:~1.0.0","7z":"npm:7zip-min@1"}}'
      },
      ['.: moment', '.: dayjs', '.: 7zip-min']
    ],
    [
      'the name of a package that comes from an SSH address',
      {
        'package.json':
          '{"dependencies":{"moment":"git@github.com:moment/moment.git","dayjs":"git@github-work:iamkun/dayjs.git","ms":"acme@git.acme.com:ms.git"}}'
      },
      ['.: moment', '.: dayjs', '.: ms']
    ]
  ])('reads %s', async (_title, files, names) => {
    await expect(listNames(files)).resolves.toStrictEqual(names)
  })

  it('reads the settings that pnpm keeps in other files', async () => {
    await expect(
      listNames({
        'package.json': '{}',
        'pnpm-workspace.yaml':
          'include: { ./config/projects.yaml: [packages], ../missing.yaml: [catalogs], ./catalog.yaml: [catalog] }',
        'config/projects.yaml': "packages: ['../apps/*', '!../apps/old']",
        'catalog.yaml': "catalog: { dates: 'npm:moment@2' }",
        'apps/old/package.json': '{ "dependencies": { "a": "1" } }',
        'apps/web/package.json': '{ "dependencies": { "dates": "catalog:" } }'
      })
    ).resolves.toStrictEqual(['apps/web: moment'])
  })

  it('names the workspace file that it cannot read', async () => {
    await expect(listNames({ 'package.json': '{ broken' })).rejects.toThrow(
      /cannot read .*package\.json/u
    )
  })
})

describe(keepNew, () => {
  it('knows the packages of the branch that a merge brings', async () => {
    const folder = createTestFolder({ 'package.json': '{}' })
    const dependency = {
      alias: 'moment',
      name: 'moment',
      workspace: '.',
      specifier: '2'
    }
    git(folder, ['init', '-q', '-b', 'main'])
    git(folder, ['add', '-A'])
    git(folder, ['commit', '-qm', 'base'])
    git(folder, ['switch', '-qc', 'other'])
    writeFileSync(
      join(folder, 'package.json'),
      '{"dependencies":{"moment":"2"}}'
    )
    git(folder, ['commit', '-qam', 'moment'])
    git(folder, ['switch', '-q', 'main'])
    const beforeMerge = await listNew([dependency], folder)
    git(folder, ['merge', '-q', '--no-commit', '--no-ff', 'other'])
    const duringMerge = await listNew([dependency], folder)

    expect(beforeMerge).toStrictEqual([dependency])
    expect(duringMerge).toStrictEqual([])
  })

  it('reads its own folder inside a hook of Git', async () => {
    const folder = createTestFolder({
      'package.json': '{}',
      'front/package.json': '{"dependencies":{"moment":"2"}}'
    })
    git(folder, ['init', '-q'])
    git(folder, ['add', '-A'])
    git(folder, ['commit', '-qm', 'base'])
    vi.stubEnv('GIT_DIR', join(folder, '.git'))
    const front = join(folder, 'front')
    const { dependencies } = await listDependencies(front)

    await expect(listNew(dependencies, front)).resolves.toStrictEqual([])
  })

  it('sees that a catalog now names another package', async () => {
    const folder = createTestFolder({
      'package.json': '{"dependencies":{"dates":"catalog:a"}}',
      'pnpm-workspace.yaml':
        "catalogs:\n  a:\n    dates: 'npm:dayjs@1'\n  b:\n    dates: 'npm:moment@2'\n"
    })
    git(folder, ['init', '-q'])
    git(folder, ['add', '-A'])
    git(folder, ['commit', '-qm', 'base'])
    writeFileSync(
      join(folder, 'pnpm-workspace.yaml'),
      "catalogs:\n  b:\n    dates: 'npm:dayjs@1'\n  a:\n    dates: 'npm:moment@2'\n"
    )
    const { dependencies } = await listDependencies(folder)

    await expect(listNew(dependencies, folder)).resolves.toStrictEqual([
      { alias: 'dates', name: 'moment', workspace: '.', specifier: 'catalog:a' }
    ])
  })

  it('sees that a catalog now names another package for a workspace that moves', async () => {
    const folder = createTestFolder({
      'package.json': '{}',
      'apps/old/package.json': '{"dependencies":{"dates":"catalog:"}}',
      'pnpm-workspace.yaml': createYaml('npm:dayjs@1')
    })
    git(folder, ['init', '-q'])
    git(folder, ['add', '-A'])
    git(folder, ['commit', '-qm', 'base'])
    git(folder, ['mv', 'apps/old', 'apps/new'])
    const { dependencies } = await listDependencies(folder)
    const moved = await listNew(dependencies, folder)
    writeFileSync(
      join(folder, 'pnpm-workspace.yaml'),
      createYaml('npm:moment@2')
    )
    const { dependencies: changed } = await listDependencies(folder)

    expect(moved).toStrictEqual([])
    await expect(listNew(changed, folder)).resolves.toStrictEqual([
      {
        alias: 'dates',
        name: 'moment',
        workspace: 'apps/new',
        specifier: 'catalog:'
      }
    ])
  })

  it('sees a new workspace beside one whose catalog has another name', async () => {
    const folder = createTestFolder({
      'package.json': '{}',
      'apps/web/package.json': '{"dependencies":{"dates":"catalog:"}}',
      'pnpm-workspace.yaml': createYaml('npm:moment@2')
    })
    git(folder, ['init', '-q'])
    git(folder, ['add', '-A'])
    git(folder, ['commit', '-qm', 'base'])
    writeFiles(folder, {
      'apps/new/package.json': '{"dependencies":{"dates":"catalog:x"}}',
      'apps/web/package.json': '{"dependencies":{"dates":"catalog:x"}}',
      'pnpm-workspace.yaml':
        "packages: ['apps/*']\ncatalogs: { x: { dates: 'npm:moment@2' } }"
    })
    const { dependencies } = await listDependencies(folder)

    await expect(listNew(dependencies, folder)).resolves.toStrictEqual([
      {
        alias: 'dates',
        name: 'moment',
        workspace: 'apps/new',
        specifier: 'catalog:x'
      }
    ])
  })

  it('goes on when it cannot read the catalogs that pnpm can', async () => {
    const folder = createTestFolder({
      'package.json': '{}',
      'pnpm-workspace.yaml': 'packages: [\n"apps/*"\n]\ncatalog: ['
    })
    git(folder, ['init', '-q'])
    git(folder, ['add', '-A'])
    git(folder, ['commit', '-qm', 'base'])
    const dependency = {
      alias: 'ms',
      name: 'ms',
      workspace: 'apps/new',
      specifier: '2'
    }

    await expect(listNew([dependency], folder)).resolves.toStrictEqual([
      dependency
    ])
  })

  it.each([
    ['./catalog.yaml: [catalog]', []],
    ['./catalog.yaml: [catalog], ../outside.yaml: [overrides]', []],
    ['./catalog.yaml: [catalog', ['moment']]
  ])(
    'reads the catalog that the last commit keeps in another file, with %s',
    async (included, names) => {
      const folder = createTestFolder({
        'package.json': '{}',
        'pnpm-workspace.yaml': `packages: ['apps/*']\ninclude: { ${included} }`,
        'catalog.yaml': "catalog: { dates: 'npm:moment@2' }",
        'apps/web/package.json': '{ "dependencies": { "dates": "catalog:" } }'
      })
      git(folder, ['init', '-q'])
      git(folder, ['add', '-A'])
      git(folder, ['commit', '-qm', 'first'])
      const added = await listNew(
        [
          {
            alias: 'dates',
            name: 'moment',
            workspace: 'apps/web',
            specifier: 'catalog:'
          }
        ],
        folder
      )

      expect(
        added.map(({ name }) => {
          return name
        })
      ).toStrictEqual(names)
    }
  )

  it('follows a project and its catalog to another folder', async () => {
    const folder = createTestFolder({
      'old/package.json': '{}',
      'old/apps/web/package.json': '{"dependencies":{"dates":"catalog:"}}',
      'old/pnpm-workspace.yaml': createYaml('npm:moment@2')
    })
    git(folder, ['init', '-q'])
    git(folder, ['add', '-A'])
    git(folder, ['commit', '-qm', 'base'])
    git(folder, ['mv', 'old', 'front'])
    const front = join(folder, 'front')
    const { dependencies } = await listDependencies(front)

    await expect(listNew(dependencies, front)).resolves.toStrictEqual([])
  })
})

describe(readLockedDependencies, () => {
  it('reads the lockfile of the package manager that runs, not a forgotten one', async () => {
    const folder = createTestFolder({
      'pnpm-lock.yaml': 'importers: { .: { dependencies: { a: 1.0.0 } } }',
      'bun.lock':
        '{ "workspaces": { "": { "dependencies": { "b": "1", }, "peerDependencies": { "c": "1" }, "optionalPeers": ["c"], } } }'
    })
    const locked = await readLockedDependencies(folder, 'bun')

    expect(
      locked.map(({ name }) => {
        return name
      })
    ).toStrictEqual(['b'])
  })

  it('reads the package that comes from a registry with a dot in its name', async () => {
    const folder = createTestFolder({
      'pnpm-lock.yaml':
        "importers: { .: { dependencies: { dates: { specifier: 'npm.acme:moment@^2.0.0', version: 'moment@npm.acme:2.0.0' } } } }"
    })
    const [locked] = await readLockedDependencies(folder, 'aube')

    expect(locked?.name).toBe('moment')
  })

  it.each([
    [
      'two documents, the first for pnpm itself',
      `---
importers: { .: { configDependencies: { plutot: 1.0.0 } } }
---
catalogs: { default: { dates: { specifier: 'npm:moment@^2.0.0', version: 2.0.0 } } }
importers: { apps/web: { dependencies: { dates: { specifier: 'catalog:', version: 'moment@2.0.0' } } } }`
    ],
    [
      'the format 13 of pnpm',
      `{
	"lockfileVersion": "13.0",
	"settings": {
		"catalogs": { "default": { "dates": { "specifier": "npm:moment@^2.0.0", "version": "2.0.0", }, }, },
	},
	"projects": { "apps/web": { "dependencies": { "dates": "catalog:", }, }, },
}`
    ]
  ])('reads %s', async (_title, lockfile) => {
    const folder = createTestFolder({ 'pnpm-lock.yaml': lockfile })

    await expect(readLockedDependencies(folder, 'aube')).resolves.toMatchObject(
      [{ alias: 'dates', name: 'moment', workspace: 'apps/web' }]
    )
  })

  it.each([
    ['npm', 'package-lock.json', '<<<<<<< HEAD'],
    [
      'aube',
      'pnpm-lock.yaml',
      'importers:\n  .:\n    dependencies:\n<<<<<<< HEAD\n      a: 1.0.0\n=======\n      b: 1.0.0\n>>>>>>> x\n'
    ]
  ] as const)(
    'reads nothing for %s in a %s that a merge left in conflict',
    async (manager, file, text) => {
      const folder = createTestFolder({ [file]: text })

      await expect(
        readLockedDependencies(folder, manager)
      ).resolves.toStrictEqual([])
    }
  )
})
