import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect } from 'vitest'
import {
  createSandboxTest,
  createWebManifest,
  MANAGERS,
  RULES
} from './helpers/project.ts'

const REFUSAL = 'moment (apps/web) is not used in this project'

const defaultIt = createSandboxTest(MANAGERS.pnpm)
const catalogIt = createSandboxTest(MANAGERS.pnpm, {
  settings: 'catalogMode: strict\n'
})

describe.each([
  { title: 'by default', it: defaultIt },
  {
    title: 'with a flat node_modules',
    it: createSandboxTest(MANAGERS.pnpm, { settings: 'nodeLinker: hoisted\n' })
  },
  {
    title: 'with one lockfile per workspace',
    it: createSandboxTest(MANAGERS.pnpm, {
      settings: 'sharedWorkspaceLockfile: false\n'
    })
  }
])('a refusal of pnpm, $title', ({ it }) => {
  it('takes the new package off the disk, and nothing else', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('new')
    const { output } = await project.run('pnpm add moment', { cwd: 'apps/web' })

    expect(output).toContain(REFUSAL)
    await expect(project.canWebImport('ms')).resolves.toBe(true)
    await expect(project.canWebImport('moment')).resolves.toBe(false)
  })

  it('keeps a package that was there before', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('before')
    await project.run('pnpm add moment --ignore-pnpmfile', { cwd: 'apps/web' })
    const { output } = await project.run('pnpm add moment-timezone', {
      cwd: 'apps/web'
    })

    expect(output).toContain(REFUSAL)
    await expect(project.canWebImport('moment')).resolves.toBe(true)
  })

  it('never removes a folder that was there before', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('own-folder')
    project.write({
      'node_modules/moment/notes.txt': 'mine',
      'apps/web/node_modules/moment/notes.txt': 'mine'
    })
    await project.run('pnpm add moment', { cwd: 'apps/web' })

    expect(existsSync(join(project.path, 'node_modules/moment'))).toBe(true)
  })

  it('leaves a folder alone in a workspace that it has never installed', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('new-workspace')
    project.write({
      'apps/new/package.json': createWebManifest({ moment: '2' }).replace(
        '"web"',
        '"new"'
      ),
      'apps/new/node_modules/moment/notes.txt': 'mine'
    })
    const { output } = await project.run('pnpm install')

    expect(output).toContain('moment (apps/new) is not used in this project')
    expect(existsSync(join(project.path, 'apps/new/node_modules/moment'))).toBe(
      true
    )
  })

  it('never follows a linked scope', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('linked-scope')
    project.write({
      'libs/moment/notes.txt': 'mine',
      'plutot.config.ts':
        "export default { recommended: false, replace: { '@types/moment': 'moment' } }"
    })
    const { output } = await project.run(
      'mkdir -p node_modules && ln -s ../../../libs node_modules/@types && pnpm add @types/moment',
      { cwd: 'apps/web' }
    )

    const found = await project.run('find libs -name notes.txt')

    expect(output).toContain('@types/moment (apps/web) is not used')
    expect(found.output).toContain('notes.txt')
  })

  it('lets an old package in, whatever address it comes from', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('address')
    project.write({
      'plutot.config.ts': 'export default { recommended: false }'
    })
    await project.run(
      'pnpm add dates@$npm_config_registry/moment/-/package.tgz',
      { cwd: 'apps/web' }
    )
    project.write({ 'plutot.config.ts': RULES })
    await project.commit()
    const { output } = await project.run(
      'pnpm add moment-timezone && echo ok',
      {
        cwd: 'apps/mobile'
      }
    )

    expect(output).toMatch(/ok\n$/u)
  })

  it.for(['..', '../src', '../../..'])(
    'never leaves node_modules for the alias %s',
    async (alias, { sandbox }) => {
      const project = sandbox.copyTemplate(`escape-${alias.length}`)
      project.write({
        'src/index.js': '',
        'apps/src/index.js': '',
        'apps/web/src/index.js': '',
        'apps/web/package.json': createWebManifest({ [alias]: 'npm:moment@2' })
      })
      await project.run('pnpm install')

      expect(
        ['.git', 'src/index.js', 'apps/src/index.js', 'apps/web/src/index.js']
          .map((path) => {
            return join(project.path, path)
          })
          .filter((path) => {
            return !existsSync(path)
          })
      ).toStrictEqual([])
    }
  )

  it('says nothing of a package that an override brings', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('override')
    const file = join(project.path, 'pnpm-workspace.yaml')
    project.write({
      'pnpm-workspace.yaml': `${readFileSync(file, 'utf8')}\noverrides:\n  ms: npm:moment@2\n`
    })
    const { output } = await project.run('pnpm install && echo installed')

    expect(output).toMatch(/installed\n$/u)
  })

  const PEER = {
    'apps/web/package.json': JSON.stringify({
      name: 'web',
      peerDependencies: { moment: '^2.0.0' },
      peerDependenciesMeta: { moment: { optional: true } }
    })
  }

  it.for(['add', 'update', 'remove'])(
    'never blames the optional peer of a workspace when another one runs %s',
    async (command, { sandbox }) => {
      const project = sandbox.copyTemplate(`other-${command}`)
      project.write({
        'plutot.config.ts':
          "export default { block: { moment: 'Old.' }, overrides: [{ workspaces: ['apps/mobile'], allow: ['moment'] }] }"
      })
      await project.run('pnpm add moment', { cwd: 'apps/mobile' })
      await project.commit()
      project.write(PEER)
      const { output } = await project.run(
        `pnpm ${command} moment && echo done`,
        { cwd: 'apps/mobile' }
      )

      expect(output).toMatch(/done\n$/u)
    }
  )

  it.for([
    'cd apps/web && pnpm add -D moment',
    'pnpm --filter @acme/site add -O moment',
    'pnpm -C apps/web add -D moment',
    'pnpm --dir apps/web add --save-dev moment',
    'pnpm --filter "@acme/site..." add --save-dev moment',
    'pnpm --filter "./apps/w*" add -D moment',
    'pnpm --filter "!mobile" add -D moment@2.0.0',
    'pnpm --filter site add --save-dev moment@2.0.0',
    'cd apps/web && pnpm --filter . add --save-dev moment',
    'cd apps/web && pnpm add -D $npm_config_registry/moment/-/package.tgz'
  ])(
    'refuses an old optional peer that `%s` adds',
    async (command, { sandbox }) => {
      const project = sandbox.copyTemplate(
        `peer-${command.replaceAll(/\W+/gu, '-')}`
      )
      project.write({
        'apps/web/package.json': PEER['apps/web/package.json'].replace(
          '"web"',
          '"@acme/site"'
        )
      })
      await project.run('pnpm install')
      await project.commit()
      const { output } = await project.run(command)

      expect(output).toMatch(
        /moment \((?:apps\/mobile, )?apps\/web(?:, apps\/mobile)?\) is not used/u
      )
    }
  )

  it('reads no version in the value of an option', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('star')
    project.write({
      'apps/web/package.json': PEER['apps/web/package.json'].replace(
        '^2.0.0',
        '*'
      )
    })
    await project.run('pnpm install')
    await project.commit()
    const { output } = await project.run(
      "pnpm --filter '*' add tailwind-merge@npm:ms && echo done"
    )

    expect(output).toMatch(/done\n$/u)
  })

  it.for(['mobile', 'mob*', './apps/mobile'])(
    'follows the filter %s when a workspace has lost its folder',
    async (filter, { sandbox }) => {
      const project = sandbox.copyTemplate(`filter-${filter.length}`)
      project.write({
        'plutot.config.ts':
          "export default { block: { moment: 'Old.' }, overrides: [{ workspaces: ['apps/mobile'], allow: ['moment'] }] }",
        ...PEER,
        'apps/old/package.json': '{"name":"old"}'
      })
      await project.run('pnpm install')
      await project.commit()
      project.remove('apps/old')
      const { output } = await project.run(
        `pnpm --filter "${filter}" add moment && echo done`
      )

      expect(output).toMatch(/done\n$/u)
    }
  )

  it.for(['left-pad: ^2.0.0', 'moment: 2.0.0'])(
    'refuses a package beside the override %s',
    async (override, { sandbox }) => {
      const project = sandbox.copyTemplate(`beside-${override.length}`)
      const file = join(project.path, 'pnpm-workspace.yaml')
      project.write({
        'pnpm-workspace.yaml': `${readFileSync(file, 'utf8')}\noverrides:\n  ${override}\n`
      })
      const { output } = await project.run('pnpm add moment', {
        cwd: 'apps/web'
      })

      expect(output).toContain(REFUSAL)
    }
  )

  it('lets `pnpm deploy` copy a workspace with an old package', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('deploy')
    await project.commitOldMoment('pnpm')
    const { output } = await project.run(
      'pnpm --filter web deploy --legacy --prod out && echo deployed'
    )

    expect(output).toMatch(/deployed\n$/u)
  })
})

describe.each([
  { title: 'with a catalog that takes each new package', it: catalogIt }
])('pnpm $title', ({ it }) => {
  it('names the catalog that pnpm has already changed', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('catalog')
    const { output } = await project.run('pnpm add moment', {
      cwd: 'apps/web'
    })

    expect(output).toContain('Take moment out of pnpm-workspace.yaml.')
  })
})

describe.each([
  { title: 'on a Node.js that is too old for the rules', it: defaultIt }
])('pnpm $title', ({ it }) => {
  it('goes on, and says that nothing was checked', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('old-node')
    project.write({
      'old-node.cjs':
        "Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '20.0.0' } })"
    })
    const { output } = await project.run(
      'NODE_OPTIONS="--require $PWD/old-node.cjs" pnpm -C apps/web add moment && echo installed'
    )

    expect(output).toContain('plutot did not check this install')
    expect(output).toMatch(/installed\n$/u)
  })
})

describe.each([
  { title: 'with a workspace that has the name of a command', it: defaultIt }
])('pnpm $title', ({ it }) => {
  it.for([
    { folder: 'up', command: 'pnpm --filter up add -D moment' },
    { folder: 'un', command: 'cd apps && pnpm -C un add -D moment' }
  ])(
    'refuses an old optional peer that `$command` adds',
    async ({ folder, command }, { sandbox }) => {
      const project = sandbox.copyTemplate(`named-${folder}`)
      project.write({
        [`apps/${folder}/package.json`]: JSON.stringify({
          name: folder,
          peerDependencies: { moment: '^2.0.0' },
          peerDependenciesMeta: { moment: { optional: true } }
        })
      })
      await project.run('pnpm install')
      await project.commit()
      const { output } = await project.run(command)

      expect(output).toContain(`moment (apps/${folder}) is not used`)
    }
  )
})
