import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLI } from './helpers/project.ts'
import { createTestFolder, writeFiles } from './helpers/temporary-folder.ts'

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

  it('refuses a package whose rule still waits, and one that has the name of a list', () => {
    const { output } = check(
      `{
        extends: ['recommended'],
        allowOnly: [],
        rules: { late: { use: 'x', needs: { node: '99' } } }
      }`,
      ['late', 'recommended']
    )

    expect(output).toContain(`✗ late\n✗ recommended\n  Why: ${NOT_IN_LIST}`)
  })

  it('leaves the packages of the project alone', () => {
    const { output, status } = check('{ allowOnly: [] }', [])

    expect(output).toContain('✓ 1 dependency follows the rules.')
    expect(status).toBe(0)
  })
})

const git = (folder: string, args: readonly string[]) => {
  spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.t', ...args], {
    cwd: folder
  })
}

const checkBranch = (dependencies: Readonly<Record<string, string>>) => {
  const folder = createTestFolder({
    'package.json': '{ "workspaces": ["apps/*"] }',
    'pnpm-workspace.yaml': "catalog:\n  dates: 'npm:date-fns@4'\n",
    'apps/old/package.json':
      '{ "dependencies": { "react": "19", "dates": "catalog:" } }',
    'apps/web/package.json': '{}',
    'plutot.config.mjs': `export default {
      allowOnly: [],
      rules: { late: { use: 'x', needs: { node: '99' }, allowIn: ['apps/api'] } }
    }`
  })
  git(folder, ['init', '-q', '-b', 'main'])
  git(folder, ['add', '-A'])
  git(folder, ['commit', '-qm', 'old'])
  rmSync(join(folder, 'apps/old'), { recursive: true })
  writeFiles(folder, {
    'apps/web/package.json': JSON.stringify({ dependencies })
  })

  return spawnSync('node', [CLI, 'check', '--base', 'main'], { cwd: folder })
    .status
}

describe('plutot check --base with allowOnly', () => {
  it.each([
    ['a package of a workspace that is gone', { react: '19' }],
    ['a folder', { a: '../../libs/a', b: './b', c: 'file:../c', d: 'link:d' }],
    ['a workspace', { a: 'workspace:*' }],
    ['a line of the catalog', { dates: 'catalog:' }]
  ])('lets in %s', (_title, dependencies) => {
    expect(checkBranch(dependencies)).toBe(0)
  })

  it.each([
    ['a new package', { zod: '4' }],
    ['the package that has the name of an alias', { dates: '1' }],
    ['a package that its rule allows elsewhere', { late: '1' }],
    ['a new package under a known name', { react: 'npm:preact@10' }],
    ['an archive', { a: 'file:../a.tgz' }],
    ['an archive in capitals', { a: './a.TGZ' }],
    ['an archive with no compression', { a: 'file:a.tar' }]
  ])('refuses %s', (_title, dependencies) => {
    expect(checkBranch(dependencies)).toBe(1)
  })
})
