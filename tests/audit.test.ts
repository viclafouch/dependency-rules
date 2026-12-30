import { describe, expect, it as test } from 'vitest'
import {
  CLI,
  createSandboxTest,
  createWebManifest,
  MANAGERS,
  RULES
} from './helpers/project.ts'
import { run } from './helpers/run.ts'
import { createTestFolder } from './helpers/temporary-folder.ts'

describe.each(
  [
    { ...MANAGERS.npm, runner: 'npx --yes' },
    { ...MANAGERS.pnpm, runner: 'pnpm dlx' },
    { ...MANAGERS.bun, runner: 'bun x' },
    { ...MANAGERS.aube, runner: 'aube dlx' }
  ].map((manager) => {
    return { ...manager, it: createSandboxTest(manager, { hasRules: false }) }
  })
)('an audit with $runner', ({ runner, it }) => {
  it('follows the Node.js that is asked, and changes nothing', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('audit')
    project.remove('plutot.config.ts')
    project.write({
      'package.json': JSON.stringify({
        name: 'root',
        workspaces: ['apps/*'],
        engines: { node: '22.18' },
        browserslist: 'baseline 2026'
      }),
      'apps/web/package.json': createWebManifest({
        '@js-temporal/polyfill': '0',
        moment: '2'
      })
    })
    await project.commit()
    const today = await project.run(`${runner} plutot check`)
    const tomorrow = await project.run(`${runner} plutot check --node 26`)
    const status = await project.run('git status --short')

    expect(today.output).toMatch(
      /✗ moment \(apps\/web\)\n[^✗]+\n1 to replace\.[^✗]+@js-temporal\/polyfill → Temporal, from Node\.js 26/u
    )
    expect(tomorrow.output).toMatch(
      /✗ @js-temporal\/polyfill \(apps\/web\)\n[^✗]+✗ moment \(apps\/web\)\n[^✗]+\n2 to replace\./u
    )
    expect(status.output).toBe('')
  })
})

describe('a check of a fresh clone', () => {
  test('reads the config before anything is installed', async () => {
    const folder = createTestFolder({
      'package.json': '{ "type": "module", "dependencies": { "ms": "2" } }',
      'plutot.config.ts': RULES
    })
    const { output } = await run({
      command: `node ${CLI} check`,
      cwd: folder,
      sandbox: { folder, registry: '' }
    })

    expect(output).toContain('1 dependency follows the rules.')
  })
})
