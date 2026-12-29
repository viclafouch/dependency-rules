import { spawnSync } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import { CLI } from './project.ts'
import { createTestFolder, writeFiles } from './temporary-folder.ts'

const run = (folder: string, program: string, args: readonly string[]) => {
  const { stdout, stderr, status } = spawnSync(program, args, {
    cwd: folder,
    encoding: 'utf8'
  })

  return { output: `${stdout}${stderr}`, status }
}

const commit = (folder: string) => {
  run(folder, 'git', ['add', '-A'])
  run(folder, 'git', [
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t.t',
    'commit',
    '-qm',
    'change'
  ])
}

const createBranch = (dependencies: Readonly<Record<string, string>>) => {
  const folder = createTestFolder({
    'package.json': '{ "workspaces": ["apps/*"], "engines": { "node": "24" } }',
    'apps/web/package.json': '{ "dependencies": { "moment": "2" } }'
  })
  run(folder, 'git', ['init', '-q', '-b', 'main'])
  commit(folder)
  run(folder, 'git', ['switch', '-qc', 'feature'])
  writeFiles(folder, {
    'apps/web/package.json': JSON.stringify({ dependencies }, null, 2)
  })
  commit(folder)

  return folder
}

const check = (folder: string, args: readonly string[] = []) => {
  return run(folder, 'node', [CLI, 'check', ...args])
}

describe('plutot check --base', () => {
  it('fails for what the branch adds, and leaves the old packages alone', () => {
    const folder = createBranch({ moment: '2', rimraf: '6' })
    const { output, status } = check(folder, ['--base', 'main'])

    expect(output).toContain('✗ rimraf (apps/web)')
    expect(output).not.toContain('moment')
    expect(status).toBe(1)
  })

  it('passes when the branch adds nothing that a rule refuses', () => {
    const folder = createBranch({ moment: '2', ms: '2' })
    const { output, status } = check(folder, ['--base', 'main'])

    expect(output).toContain('✓ No new package breaks a rule since main.')
    expect(status).toBe(0)
  })

  it('starts from where the branch left, whatever came after', () => {
    const folder = createBranch({ moment: '2', ms: '2' })
    run(folder, 'git', ['switch', '-q', 'main'])
    writeFiles(folder, { 'apps/web/package.json': '{}' })
    commit(folder)
    run(folder, 'git', ['switch', '-q', 'feature'])

    expect(check(folder, ['--base', 'main']).status).toBe(0)
  })

  it.each(['origin/main', '--help', 'main:./package.json'])(
    'says that it cannot find %s',
    (base) => {
      const { output, status } = check(createBranch({}), [`--base=${base}`])

      expect(output).toContain(`cannot find the commit "${base}"`)
      expect(status).toBe(1)
    }
  )
})

describe('plutot check in GitHub Actions', () => {
  it('marks the line of the package.json', () => {
    const folder = createBranch({ ms: '2', moment: '2' })
    vi.stubEnv('GITHUB_ACTIONS', 'true')
    const { output } = check(folder)

    expect(output).toContain(
      '::error file=apps/web/package.json,line=4,title=moment is not used in this project::Use instead: date-fns, as Temporal needs'
    )
  })
})
