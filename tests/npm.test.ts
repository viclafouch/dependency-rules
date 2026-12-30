import { describe, expect } from 'vitest'
import { createSandboxTest, MANAGERS } from './helpers/project.ts'

const it = createSandboxTest(MANAGERS.npm)

describe('the command line of npm', () => {
  it.for([
    'npm install npm:moment',
    'npm inst moment',
    'npm it moment',
    'npm install --workspace=web tailwind-merge',
    'npm install -w mobile -w web tailwind-merge'
  ])('refuses `%s`', async (command, { sandbox }) => {
    const project = sandbox.copyTemplate(`refused-${command.length}`)
    const { output } = await project.run(command)

    expect(output).toContain('is not used in this project')
  })

  it.for([
    'npm install -w mobile tailwind-merge',
    'npm install -w ./apps/mobile/ tailwind-merge'
  ])('allows `%s`', async (command, { sandbox }) => {
    const project = sandbox.copyTemplate(`allowed-${command.length}`)
    const { output } = await project.run(`${command} && echo installed`)

    expect(output).toMatch(/installed\n$/u)
  })

  it.for([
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
