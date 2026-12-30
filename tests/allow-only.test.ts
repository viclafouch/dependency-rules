import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { CLI } from './helpers/project.ts'
import { createTestFolder } from './helpers/temporary-folder.ts'

const NOT_IN_LIST = 'It is not in `allowOnly`'

const check = (config: string, args: readonly string[]) => {
  const folder = createTestFolder({
    'package.json':
      '{ "workspaces": ["apps/*"], "dependencies": { "react": "19" } }',
    'apps/web/package.json': '{ "name": "@acme/web" }',
    'plutot.config.mjs': `export default ${config}`
  })
  const { stdout, stderr, status } = spawnSync(
    'node',
    [CLI, 'check', ...args],
    {
      cwd: folder,
      encoding: 'utf8'
    }
  )

  return { output: `${stdout}${stderr}`, status }
}

describe('plutot check with allowOnly', () => {
  it.each([
    ['a package of the list', 'zod'],
    ['a package of a scope in the list', '@tanstack/react-query'],
    ['a package that a rule allows', 'ts-node'],
    ['a fact that the project names itself', 'moment'],
    ['a package that the project has', 'react'],
    ['a workspace', '@acme/web'],
    ['plutot', 'plutot']
  ])('lets in %s', (_title, name) => {
    const { output, status } = check(
      `{
        extends: ['recommended'],
        allowOnly: ['zod', '@tanstack/*', 'moment'],
        rules: { 'ts-node': 'allow' }
      }`,
      [name]
    )

    expect(output).toContain(`✓ No rule refuses ${name}.`)
    expect(status).toBe(0)
  })

  it('refuses what is not in the list, and says so', () => {
    const { output, status } = check("{ allowOnly: ['zod'] }", ['dayjs'])

    expect(output).toContain(`✗ dayjs\n  Why: ${NOT_IN_LIST}`)
    expect(status).toBe(1)
  })

  it.each([
    ['a rule of the project', '@tanstack/react-form', 'our own form'],
    [
      'a fact, in a scope of the list',
      '@types/glob',
      'the types of the package'
    ]
  ])('gives the advice of %s first', (_title, name, advice) => {
    const { output } = check(
      `{
        extends: ['recommended'],
        allowOnly: ['@tanstack/*', '@types/*'],
        rules: { '@tanstack/react-form': { use: 'our own form' } }
      }`,
      [name]
    )

    expect(output).toContain(`Use instead: ${advice}`)
  })

  it('refuses every new package with an empty list', () => {
    expect(check('{ allowOnly: [] }', ['zod']).status).toBe(1)
  })

  it('leaves the packages of the project alone', () => {
    const { output, status } = check('{ allowOnly: [] }', [])

    expect(output).toContain('✓ 1 dependency follows the rules.')
    expect(status).toBe(0)
  })
})
