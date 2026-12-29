import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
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

  it('sees a refused package in a new workspace beside one that moved', () => {
    const folder = createBranch({ ms: '2' })
    run(folder, 'git', ['switch', '-q', 'main'])
    writeFiles(folder, {
      'apps/old/package.json': '{"name":"old","dependencies":{"request":"2"}}'
    })
    commit(folder)
    run(folder, 'git', ['mv', 'apps/old', 'apps/moved'])
    const moved = check(folder, ['--base', 'main'])
    writeFiles(folder, {
      'apps/new/package.json': '{"name":"new","dependencies":{"request":"2"}}'
    })
    const added = check(folder, ['--base', 'main'])

    expect(moved.status).toBe(0)
    expect(added.output).toContain('✗ request (apps/new)')
  })

  it('follows the whole project to another folder', () => {
    const folder = createTestFolder({
      'web/package.json': '{"name":"web","dependencies":{"request":"2"}}'
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    run(folder, 'git', ['mv', 'web', 'frontend'])

    expect(check(join(folder, 'frontend'), ['--base', 'main']).status).toBe(0)
  })

  it('forgets a rebase that is over', () => {
    const folder = createBranch({ moment: '2', request: '2' })
    run(folder, 'git', ['update-ref', '--no-deref', 'REBASE_HEAD', 'HEAD'])

    expect(check(folder, ['--base', 'main']).output).toContain('✗ request')
  })

  it('asks for the history of a shallow clone', () => {
    const folder = createBranch({ moment: '2' })
    run(folder, 'git', ['switch', '-q', 'main'])
    writeFiles(folder, { 'notes.txt': '' })
    commit(folder)
    const clone = join(folder, 'clone')
    run(folder, 'git', [
      'clone',
      '-q',
      '--depth=1',
      '--no-single-branch',
      '--branch=feature',
      `file://${folder}`,
      clone
    ])

    expect(check(clone, ['--base', 'origin/main']).output).toContain(
      'fetch-depth: 0'
    )
  })

  it.each(['origin/main', '--help', 'main:./package.json'])(
    'says that it cannot find %s',
    (base) => {
      const { output, status } = check(createBranch({}), [`--base=${base}`])

      expect(output).toContain(`cannot find where this branch left "${base}"`)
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

  it('looks in the dependencies alone, and marks a package once', () => {
    const folder = createBranch({})
    writeFiles(folder, {
      'apps/web/package.json': `{
  "scripts": {
    "moment": "node dates.js"
  },
  "devDependencies": {
    "moment": "2"
  },
  "peerDependencies": {
    "moment": "2"
  }
}`
    })
    vi.stubEnv('GITHUB_ACTIONS', 'true')
    const { output } = check(folder)

    expect(
      output.match(/::error file=apps\/web\/package\.json,line=\d+/gu)
    ).toStrictEqual(['::error file=apps/web/package.json,line=6'])
  })
})
