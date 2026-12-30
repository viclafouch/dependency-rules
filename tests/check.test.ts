import { spawnSync } from 'node:child_process'
import { mkdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { CLI } from './helpers/project.ts'
import { createTestFolder, writeFiles } from './helpers/temporary-folder.ts'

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

const createProject = () => {
  return createTestFolder({
    'package.json': '{ "workspaces": ["apps/*"], "engines": { "node": "24" } }',
    'apps/legacy/package.json': '{}',
    'plutot.config.mjs':
      "export default { overrides: [{ workspaces: ['apps/legacy'], allow: ['request'] }] }"
  })
}

const createManifest = (name: string) => {
  return JSON.stringify({ name, dependencies: { request: '2' } })
}

describe('what plutot check prints', () => {
  it('gives one advice for the packages that share it, and counts those that need no other', () => {
    const folder = createTestFolder({
      'package.json':
        '{ "dependencies": { "@a/one": "1", "@a/two": "1", "request": "2" } }',
      'plutot.config.mjs':
        "export default { recommended: false, replace: { '@a/*': 'b', request: { with: 'fetch', builtIn: true } } }"
    })

    expect(check(folder).output).toContain(
      `✗ @a/one
✗ @a/two
  Use instead: b

✗ request
  Use instead: fetch

3 to replace. 1 of them needs no new package`
    )
  })

  it('counts a package once, and as removable when no workspace needs another one', () => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      'apps/new/package.json':
        '{ "engines": { "node": "26" }, "browserslist": "baseline 2026", "dependencies": { "moment": "2" } }',
      'apps/old/package.json':
        '{ "engines": { "node": "22" }, "dependencies": { "moment": "2", "left-pad": "1" } }'
    })

    expect(check(folder).output).toContain(
      '2 to replace. 1 of them needs no new package'
    )
  })

  it('accepts an allowed address in a catalog, and by name', () => {
    const address = 'https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz'
    const folder = createTestFolder({
      'package.json': '{ "dependencies": { "xlsx": "catalog:" } }',
      'pnpm-workspace.yaml': `catalog:\n  xlsx: ${address}`
    })

    expect(check(folder).status).toBe(0)
    expect(check(folder, [`xlsx@${address}`]).status).toBe(0)
    expect(check(folder, ['xlsx@0.18.5']).status).toBe(1)
    expect(check(folder, ['xlsx', `xlsx@${address}`]).status).toBe(1)
  })

  it('keeps fetch for later when Node.js has none', () => {
    const folder = createTestFolder({
      'package.json':
        '{ "engines": { "node": "16" }, "dependencies": { "node-fetch": "2" } }'
    })

    expect(check(folder).output).toContain(
      'node-fetch → fetch, from Node.js 18'
    )
  })

  it.each([
    ['package-lock.json', 'npx plutot init'],
    ['pnpm-lock.yaml', 'pnpm dlx plutot init'],
    ['bun.lock', 'bunx plutot init'],
    ['aube-lock.yaml', 'aubx plutot init']
  ])('names the command of a project with %s', (lockfile, command) => {
    const folder = createTestFolder({ 'package.json': '{}', [lockfile]: '' })

    expect(check(folder).output).toContain(`install follow it: ${command}\n`)
  })

  it('names no set up that Yarn cannot do', () => {
    const folder = createTestFolder({ 'package.json': '{}', 'yarn.lock': '' })

    expect(check(folder).output).not.toContain('install follow it')
  })
})

describe('plutot check --base with an address', () => {
  it('keeps an old package that leaves its address for the registry', () => {
    const folder = createTestFolder({
      'package.json':
        '{ "dependencies": { "moment": "https://a.com/moment.tgz" } }'
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    writeFiles(folder, {
      'package.json': '{ "dependencies": { "moment": "^2.0.0" } }'
    })

    expect(check(folder, ['--base', 'main']).status).toBe(0)
    expect(check(folder).status).toBe(1)
  })
})

describe('plutot check --base', () => {
  it('fails for what the branch adds, and leaves the old packages alone', () => {
    const folder = createBranch({ moment: '2', 'left-pad': '6' })
    const { output, status } = check(folder, ['--base', 'main'])

    expect(output).toContain('✗ left-pad (apps/web)')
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

  it.each([
    { title: 'a workspace with no name', from: 'apps/old', to: 'apps/new' },
    { title: 'a project that becomes a monorepo', from: '.', to: 'apps/site' }
  ])('follows the packages of $title', ({ from, to }) => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      [join(from, 'package.json')]: JSON.stringify({
        workspaces: ['apps/*'],
        dependencies: { request: '2', ms: '2' }
      })
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    mkdirSync(join(folder, to), { recursive: true })
    renameSync(
      join(folder, from, 'package.json'),
      join(folder, to, 'package.json')
    )
    writeFiles(folder, { 'package.json': '{ "workspaces": ["apps/*"] }' })
    const moved = check(folder, ['--base', 'main'])
    writeFiles(folder, {
      'apps/a/package.json': '{ "dependencies": { "request": "2" } }'
    })
    const added = check(folder, ['--base', 'main'])

    expect(moved.status).toBe(0)
    expect(added.output).toContain('✗ request (apps/a)')
  })

  it.each([
    {
      title: 'a file that is no longer JSON',
      change: (folder: string) => {
        writeFiles(folder, { 'other/package.json': '{' })
      }
    },
    {
      title: 'a file that nobody can read',
      change: (folder: string) => {
        rmSync(join(folder, 'other/package.json'))
        mkdirSync(join(folder, 'other/package.json'))
      }
    },
    {
      title: 'a file that a sparse checkout hides',
      change: (folder: string) => {
        run(folder, 'git', ['sparse-checkout', 'set', 'apps'])
      }
    }
  ])('lets no package in because of $title', ({ change }) => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      'other/package.json': '{ "dependencies": { "request": "2" } }'
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    change(folder)
    writeFiles(folder, {
      'apps/new/package.json': '{ "dependencies": { "request": "2" } }'
    })

    expect(check(folder, ['--base', 'main']).output).toContain(
      '✗ request (apps/new)'
    )
  })

  it('reads the right file after a folder with a line break in its name', () => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      'a\nb/package.json': '{ "dependencies": { "request": "2" } }',
      'apps/ms/package.json': '{ "dependencies": { "ms": "2" } }',
      'apps/web/package.json': '{ "dependencies": { "request": "2" } }'
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    writeFiles(folder, {
      'apps/new/package.json': '{ "dependencies": { "request": "2" } }'
    })
    const { output } = check(folder, ['--base', 'main'])

    expect(output).toContain('✗ request (apps/new)')
  })

  it('lets one workspace alone take a package that left two sections', () => {
    const manifest = JSON.stringify({
      devDependencies: { request: '2' },
      peerDependencies: { request: '2' }
    })
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      'apps/old/package.json': manifest
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    run(folder, 'git', ['mv', 'apps/old', 'apps/new'])
    const moved = check(folder, ['--base', 'main'])
    writeFiles(folder, { 'apps/two/package.json': manifest })

    expect(moved.status).toBe(0)
    expect(check(folder, ['--base', 'main']).output).toContain('✗ request')
  })

  it('follows two moves at once, whatever the colors of Git', () => {
    const folder = createTestFolder({
      'package.json': createManifest('site'),
      'pnpm-workspace.yaml': 'packages: [apps/*, modules/*, packages/*]',
      'packages/two/package.json': createManifest('two')
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    run(folder, 'git', ['config', 'color.ui', 'always'])
    commit(folder)
    mkdirSync(join(folder, 'modules'))
    run(folder, 'git', ['mv', 'packages/two', 'modules/two'])
    writeFiles(folder, {
      'package.json': '{ "name": "root" }',
      'apps/site/package.json':
        '{ "name": "site", "dependencies": { "ms": "2" } }',
      'apps/site-api/package.json': createManifest('site-api')
    })

    expect(check(folder, ['--base', 'main']).status).toBe(0)
  })

  it('keeps a move apart from a package that leaves the root', () => {
    const folder = createTestFolder({
      'package.json':
        '{ "name": "root", "workspaces": ["packages/*"], "dependencies": { "request": "2" } }',
      'packages/old/package.json': '{ "dependencies": { "request": "2" } }'
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    run(folder, 'git', ['mv', 'packages/old', 'packages/new'])
    writeFiles(folder, {
      'package.json': '{ "name": "root", "workspaces": ["packages/*"] }',
      'packages/api/package.json': createManifest('api')
    })

    expect(check(folder, ['--base', 'main']).status).toBe(0)
  })

  it('writes no file, whatever the base is', () => {
    const folder = createBranch({})
    check(folder, ['--base=--output=written'])

    expect(run(folder, 'git', ['status', '--short']).output).toBe('')
  })

  it('sees another package behind the alias of a workspace that moved', () => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      'apps/old/package.json':
        '{ "name": "old", "dependencies": { "http": "npm:ky@1" } }'
    })
    run(folder, 'git', ['init', '-q', '-b', 'main'])
    commit(folder)
    run(folder, 'git', ['mv', 'apps/old', 'apps/new'])
    writeFiles(folder, {
      'apps/new/package.json':
        '{ "name": "old", "dependencies": { "http": "npm:request@2" } }'
    })

    expect(check(folder, ['--base', 'main']).output).toContain(
      '✗ request (apps/new)'
    )
  })

  it('reads the old files that a partial clone left on the server', () => {
    const folder = createBranch({ moment: '2', ms: '2' })
    run(folder, 'git', ['config', 'uploadpack.allowFilter', 'true'])
    const clone = join(folder, 'clone')
    run(folder, 'git', [
      'clone',
      '-q',
      '--filter=blob:none',
      `file://${folder}`,
      clone
    ])

    expect(check(clone, ['--base', 'origin/main']).status).toBe(0)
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

      expect(output).toContain(
        `cannot find where this branch started from "${base}"`
      )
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

describe('plutot check with the names of packages', () => {
  it('says what to use instead of a package that nobody added yet', () => {
    const { output, status } = check(createProject(), ['request@2', 'react'])

    expect(output).toContain('✗ request\n  Use instead: fetch')
    expect(output).toContain('✓ No rule refuses react.')
    expect(status).toBe(1)
  })

  it('says that no rule is against the others', () => {
    const { output, status } = check(createProject(), ['react', '@acme/ui'])

    expect(output).toContain('✓ No rule refuses react and @acme/ui.')
    expect(status).toBe(0)
  })

  it('answers once for a package that is asked twice', () => {
    const { output } = check(createProject(), ['react', 'react@19'])

    expect(output).toContain('✓ No rule refuses react.')
  })

  it('says why the project allows a package', () => {
    const folder = createTestFolder({
      'package.json': '{}',
      'plutot.config.mjs':
        "export default { allow: ['tsx', { name: 'ts-node', why: 'NestJS needs it.' }] }"
    })

    expect(check(folder, ['tsx', 'ts-node']).output).toContain(
      '✓ No rule refuses tsx and ts-node.\n  ts-node: NestJS needs it.\n'
    )
  })

  it('says why one folder alone takes the package', () => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      'apps/legacy/package.json': '{}',
      'plutot.config.mjs': `export default {
        overrides: [
          {
            workspaces: ['apps/legacy'],
            allow: [{ name: 'moment', why: 'The old charts need it.' }]
          }
        ]
      }`
    })

    expect(check(folder, ['moment']).output).toContain(
      'Allowed in: apps/legacy (The old charts need it.)'
    )
  })

  it('answers for the workspaces that run a newer Node.js', () => {
    const folder = createTestFolder({
      'package.json':
        '{ "workspaces": ["apps/*"], "engines": { "node": "20" } }',
      'apps/new/package.json': '{ "engines": { "node": "26" } }',
      'plutot.config.mjs':
        "export default { replace: { late: { with: 'node', needs: { node: '26' } } } }"
    })
    const { output } = check(folder, ['late'])

    expect(output).toContain('✗ late (apps/new)')
    expect(output).toContain('✓ No rule refuses late in the other workspaces.')
  })

  it('says where an override refuses the package, and names a folder that is not there', () => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }',
      'apps/web/package.json': '{}',
      'plutot.config.mjs': `export default {
        overrides: [
          { workspaces: ['apps/web'], block: { jsdom: 'Not here.' } },
          { workspaces: ['apps/wbe'], allow: ['zod'] }
        ]
      }`
    })
    const { output, status } = check(folder, ['jsdom', 'zod'])

    expect(output).toContain('✗ jsdom (apps/web)\n  Why: Not here.')
    expect(output).toContain('✓ No rule refuses jsdom in the other workspaces.')
    expect(output).toContain('✓ No rule refuses zod.')
    expect(output).toContain('! No workspace matches apps/wbe')
    expect(status).toBe(1)
  })

  it('names the folders that keep the package', () => {
    const { output } = check(createProject(), ['request'])

    expect(output).toContain('Allowed in: apps/legacy')
  })

  it.each([
    [['./request'], '"./request" is not a package name'],
    [['request', '--base', 'main'], 'not both at once']
  ])('stops at %j', (args, message) => {
    const { output, status } = check(createProject(), args)

    expect(output).toContain(message)
    expect(status).toBe(1)
  })
})
