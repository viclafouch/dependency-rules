import { describe, expect } from 'vitest'
import { createSandboxTest, MANAGERS } from './project.ts'

const it = createSandboxTest(MANAGERS.bun)

describe('the command line of bun', () => {
  it.for([
    'bun add npm:moment',
    'bun add moment@npm:2.0.0',
    'bun add $npm_config_registry/moment/-/package.tgz',
    'cd apps/web && bun add tailwind-merge'
  ])('refuses `%s`', async (command, { sandbox }) => {
    const project = sandbox.copyTemplate(`refused-${command.length}`)
    const { output } = await project.run(command)

    expect(output).toContain('is not used in this project')
  })

  it.for([
    'bun add --cwd apps/mobile tailwind-merge',
    'bun add --filter mobile tailwind-merge',
    'mkdir -p apps/mobile/src && cd apps/mobile/src && bun add tailwind-merge'
  ])('allows `%s`', async (command, { sandbox }) => {
    const project = sandbox.copyTemplate(`allowed-${command.length}`)
    const { output } = await project.run(`${command} && echo installed`)

    expect(output).toMatch(/installed\n$/u)
  })

  it('allows the bare address that a rule advises', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('advised')
    const { host } = new URL(sandbox.registry)
    project.write({
      'plutot.config.ts': `export default { rules: { moment: { use: 'the build on ${host}' } } }`
    })
    const { output } = await project.run(
      `bun add ${sandbox.registry}moment/-/package.tgz && echo installed`
    )

    expect(output).toMatch(/installed\n$/u)
  })
})
