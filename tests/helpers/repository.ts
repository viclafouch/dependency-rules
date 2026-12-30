import { spawnSync } from 'node:child_process'
import { CLI } from './project.ts'
import { createTestFolder, writeFiles } from './temporary-folder.ts'

export const run = (
  folder: string,
  program: string,
  args: readonly string[]
) => {
  const { stdout, stderr, status } = spawnSync(program, args, {
    cwd: folder,
    encoding: 'utf8'
  })

  return { output: `${stdout}${stderr}`, status }
}

export const commit = (folder: string) => {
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

export const createBranch = (
  dependencies: Readonly<Record<string, string>>
) => {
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

export const check = (folder: string, args: readonly string[] = []) => {
  return run(folder, 'node', [CLI, 'check', ...args])
}

export const createManifest = (name: string) => {
  return JSON.stringify({ name, dependencies: { request: '2' } })
}
