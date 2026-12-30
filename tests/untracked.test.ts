import { renameSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  check,
  commit,
  createBranch,
  createManifest,
  run
} from './helpers/repository.ts'
import { createTestFolder, writeFiles } from './helpers/temporary-folder.ts'

const createLinks = () => {
  const folder = createTestFolder({
    'package.json':
      '{ "workspaces": ["vendor/*/packages/*", "linked/one", "libs/*"] }',
    'vendor/mono/README.md': 'A folder, before it is a repository',
    'libs/old/package.json': createManifest('old'),
    'elsewhere/one/package.json': createManifest('one')
  })
  run(folder, 'git', ['init', '-q', '-b', 'main'])
  run(join(folder, 'libs/old'), 'git', ['init', '-q'])
  commit(join(folder, 'libs/old'))
  commit(folder)
  run(folder, 'git', ['switch', '-qc', 'feature'])

  return folder
}

describe('plutot check --base beside folders that Git does not track', () => {
  it('sees a repository that the branch links, and leaves an old one alone', () => {
    const folder = createBranch({ ms: '2' })
    const link = (name: string) => {
      writeFiles(folder, {
        [`apps/${name}/package.json`]: createManifest(name)
      })
      run(join(folder, 'apps', name), 'git', ['init', '-q'])
      commit(join(folder, 'apps', name))
      commit(folder)
    }

    run(folder, 'git', ['switch', '-q', 'main'])
    link('old')
    run(folder, 'git', ['switch', '-qc', 'links'])
    const before = check(folder, ['--base', 'main'])
    link('new')
    const after = check(folder, ['--base', 'main'])

    expect(before.status).toBe(0)
    expect(after.output).toContain('✗ request (apps/new)\n')
  })

  it.each(['vendor/mono/packages/a', 'vendor/mono'])(
    'sees a workspace of a folder that becomes a repository, with one in %s',
    (repository) => {
      const folder = createLinks()
      writeFiles(folder, {
        'vendor/mono/packages/a/package.json': createManifest('a')
      })
      run(folder, 'git', ['rm', '-rq', '--cached', 'vendor'])

      for (const place of new Set([repository, 'vendor/mono'])) {
        run(join(folder, place), 'git', ['init', '-q'])
        commit(join(folder, place))
      }

      commit(folder)

      expect(check(folder, ['--base', 'main']).output).toContain(
        '✗ request (vendor/mono/packages/a)'
      )
    }
  )

  it('reads the old packages behind a link, and sees a new one', () => {
    const folder = createLinks()
    run(folder, 'git', ['switch', '-q', 'main'])
    symlinkSync('elsewhere', join(folder, 'linked'))
    commit(folder)
    run(folder, 'git', ['switch', '-qc', 'behind'])
    const before = check(folder, ['--base', 'main'])
    writeFiles(folder, {
      'elsewhere/one/package.json': JSON.stringify({
        dependencies: { request: '2', 'node-fetch': '3' }
      })
    })
    const after = check(folder, ['--base', 'main'])

    expect(before.status).toBe(0)
    expect(after.output).toContain('✗ node-fetch (linked/one)')
    expect(after.output).not.toContain('✗ request')
  })

  it('follows a folder that moves and leaves a link behind', () => {
    const folder = createLinks()
    run(folder, 'git', ['switch', '-q', 'main'])
    writeFiles(folder, { 'linked/one/package.json': createManifest('one') })
    commit(folder)
    run(folder, 'git', ['switch', '-qc', 'moved'])
    renameSync(join(folder, 'linked'), join(folder, 'moved'))
    symlinkSync('moved', join(folder, 'linked'))
    commit(folder)

    expect(check(folder, ['--base', 'main']).status).toBe(0)
  })

  it('refuses what a repository brings when nobody has linked it yet', () => {
    const folder = createLinks()
    writeFiles(folder, { 'libs/new/package.json': createManifest('new') })
    run(join(folder, 'libs/new'), 'git', ['init', '-q'])

    expect(check(folder, ['--base', 'HEAD']).output).toContain(
      '✗ request (libs/new)\n'
    )
  })

  it('reads the branch when a workspace is outside the repository', () => {
    const parent = createTestFolder({
      'outer/package.json': '{}',
      'project/package.json': '{ "workspaces": ["../outer"] }'
    })
    const folder = join(parent, 'project')
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)

    expect(check(folder, ['--base', 'main']).output).toContain(
      '✓ No new package breaks a rule since main'
    )
  })

  it('keeps an ignored folder apart from a link beside it', () => {
    const folder = createBranch({ ms: '2' })
    writeFiles(folder, {
      '.gitignore': 'apps/generated\n',
      'apps/generated/package.json': createManifest('generated'),
      'elsewhere/package.json': '{"dependencies":{"ms":"2"}}'
    })
    symlinkSync('../elsewhere', join(folder, 'apps/link'))

    expect(check(folder, ['--base', 'main']).status).toBe(0)
  })
})
