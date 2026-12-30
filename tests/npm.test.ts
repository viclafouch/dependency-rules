import { describe, expect } from 'vitest'
import { createSandboxTest, MANAGERS } from './helpers/project.ts'

const it = createSandboxTest(MANAGERS.npm)

describe('the command line of npm', () => {
  it.for([
    'npm install npm:moment',
    'npm inst moment',
    'npm it moment',
    'npm install --workspace=web tailwind-merge',
    'npm install -w mobile -w web tailwind-merge',
    'npm install -w apps tailwind-merge',
    'npm install --workspaces tailwind-merge',
    'npm_config_workspaces=true npm install tailwind-merge',
    'NPM_CONFIG_WORKSPACE=web npm install tailwind-merge',
    'npm install --ws=true tailwind-merge',
    'npm install -w "$PWD/apps/web" tailwind-merge',
    'npm install -w mobile --include-workspace-root tailwind-merge',
    'npm install -w mobile --iwr=true tailwind-merge'
  ])('refuses `%s`', async (command, { sandbox }) => {
    const project = sandbox.copyTemplate(`refused-${command.length}`)
    const { output } = await project.run(command)

    expect(output).toContain('is not used in this project')
  })

  it.for([
    'npm install -w mobile tailwind-merge',
    'npm install -w ./apps/mobile/ tailwind-merge',
    'npm install --workspaces --no-workspaces ms',
    'npm_config_workspaces=true npm install -w mobile tailwind-merge'
  ])('allows `%s`', async (command, { sandbox }) => {
    const project = sandbox.copyTemplate(`allowed-${command.length}`)
    const { output } = await project.run(`${command} && echo installed`)

    expect(output).toMatch(/installed\n$/u)
  })

  it.for([
    ['npm install --workspaces moment', 'apps/*'],
    ['npm install -w apps moment', 'apps/*'],
    ['npm_config_workspace=web npm install -w mobile moment', 'apps/mobile']
  ] as const)(
    'allows `%s` when %s alone takes it',
    async ([command, workspace], { sandbox }) => {
      const project = sandbox.copyTemplate(`inside-${command.length}`)
      project.write({
        'plutot.config.ts': `export default { overrides: [{ workspaces: ['${workspace}'], allow: ['moment'] }] }`
      })
      const { output } = await project.run(`${command} && echo installed`)

      expect(output).toMatch(/installed\n$/u)
    }
  )

  it.for([
    'npm ins moment-timezone',
    'npm isntall moment-timezone',
    'npm install -D moment-timezone',
    'npm install --omit optional --loglevel error --save-exact moment-timezone',
    'npm install -w web --legacy-peer-deps moment-timezone',
    'npm install --tag latest --fetch-retries 2 moment-timezone',
    'npm install --audit false --save true moment-timezone',
    'npm install --no-audit --no-fund'
  ])('takes no option for a package in `%s`', async (command, { sandbox }) => {
    const project = sandbox.copyTemplate(command.replaceAll(/\W+/gu, '-'))
    project.write({
      'plutot.config.ts':
        "export default { newPackages: 'ask', allow: ['moment-timezone'] }"
    })
    const { output } = await project.run(`${command} && echo installed`)

    expect(output).toMatch(/installed\n$/u)
  })

  it('fails `init` when a setting keeps npm from calling the rules', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('ignored')
    project.write({ '.npmrc': 'ignore-extension=true\n' })
    const { hasSucceeded, output } = await project.run(
      'node_modules/.bin/plutot init'
    )

    expect(output).toContain('never called plutot')
    expect(hasSucceeded).toBe(false)
  })

  it('takes a workspace that has the name of a command, and no folder two levels down', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('names')
    project.write({
      'package.json':
        '{"type":"module","workspaces":["apps/*","apps/group/*"],"devDependencies":{"plutot":"*"}}',
      'apps/it/package.json': '{"name":"it"}',
      'apps/group/deep/package.json': '{"name":"deep"}',
      'plutot.config.ts':
        "export default { newPackages: 'ask', allow: ['ms'], overrides: [{ workspaces: ['apps/group/deep'], block: { ms: 'Not here.' } }] }"
    })
    const named = await project.run('npm -w it install ms && echo installed')
    const parent = await project.run('npm install -w apps ms && echo installed')

    expect(named.output).toMatch(/installed\n$/u)
    expect(parent.output).toMatch(/installed\n$/u)
  })

  it('tells how to keep out an npm that skips the rules, once', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('old-npm')
    const before = await project.run('node_modules/.bin/plutot init')
    await project.run(
      `npm pkg set devEngines.packageManager.name=npm 'devEngines.packageManager.version=>=12'`
    )
    const after = await project.run('node_modules/.bin/plutot init')

    expect(before.output).toContain('! npm 11 skips the rules')
    expect(after.output).not.toContain('! npm 11')
    expect(after.hasSucceeded).toBe(true)
  })

  it('tells apart two workspaces that share a name without its scope', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('twins')
    project.write({
      'apps/web/package.json': '{"name":"@acme/mobile"}'
    })
    await project.run('npm install')
    const { output } = await project.run(
      'npm install -w mobile tailwind-merge && echo installed'
    )

    expect(output).toMatch(/installed\n$/u)
  })

  it('reads no rule when a plain install brings nothing', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('nothing-new')
    project.remove('plutot.config.ts')
    const { output } = await project.run('npm install && echo installed')

    expect(output).toMatch(/installed\n$/u)
  })
})
