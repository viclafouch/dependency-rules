import { describe, expect } from 'vitest'
import { createSandboxTest, MANAGERS } from './project.ts'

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
})
