import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { listDockerfilesWithout } from '../src/commands/dockerfiles.ts'
import { warnAboutIgnoredFiles } from '../src/commands/ignored.ts'
import { init } from '../src/commands/init.ts'
import { findProjectDir } from '../src/project/find-folders.ts'
import { run } from './helpers/repository.ts'
import { createTestFolder } from './helpers/temporary-folder.ts'

const listFiles = (folder: string) => {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' }).toSorted()
}

describe(init, () => {
  it.each([
    [{ 'yarn.lock': '' }, 'Yarn cannot refuse a package at install time'],
    [{ 'bun.lockb': '' }, 'bun install --save-text-lockfile'],
    [{ 'package.json': '{}' }, 'run an install first'],
    [
      {
        'bun.lock': '{}',
        'bunfig.toml': '[install.security]\nscanner = "other"\n'
      },
      'bunfig.toml already has a security setting'
    ],
    [
      { 'aube-lock.yaml': '', 'aube-workspace.yaml': 'securityScanner: other' },
      'aube-workspace.yaml already has a security setting'
    ],
    [
      { 'package-lock.json': '{}', '.npm-extension.cjs': '' },
      'npm takes one extension alone'
    ],
    [
      { 'aube-lock.yaml': '', 'plutot.scanner.mjs': 'export {}' },
      'plutot.scanner.mjs already exists'
    ]
  ])('changes nothing in %j, and says why', (files, message) => {
    const folder = createTestFolder(files)
    const before = listFiles(folder)

    expect(() => {
      init(folder)
    }).toThrow(message)
    expect(listFiles(folder)).toStrictEqual(before)
  })

  it('names the root from the folder of a workspace', () => {
    const folder = createTestFolder({
      'pnpm-lock.yaml': '',
      'apps/web/package.json': '{}'
    })

    expect(() => {
      init(join(folder, 'apps/web'))
    }).toThrow('where its lockfile is: ../..')
  })
})

describe(findProjectDir, () => {
  it('runs no config that sits above the repository', () => {
    const folder = createTestFolder({
      'plutot.config.mjs': 'throw new Error("not mine")',
      'project/.git/HEAD': '',
      'project/apps/web/package.json': '{}'
    })
    const start = join(folder, 'project/apps/web')

    expect(findProjectDir(start)).toBe(start)
  })
})

describe(listDockerfilesWithout, () => {
  it('finds the images that would stop building', () => {
    const folder = createTestFolder({
      Dockerfile: 'FROM node\nCOPY package*.json ./\nRUN npm ci\n',
      'apps/api/Dockerfile': 'COPY --chown=node package.json pnpm-lock.yaml ./',
      'apps/web/Dockerfile': 'COPY package.json .npm-extension.mjs ./',
      'lines.Dockerfile': 'COPY \\\n  package-lock.json \\\n  ./',
      'python.Dockerfile': 'FROM python\nCOPY package.json /app/',
      'all.Dockerfile': 'COPY . .',
      'deploy/Dockerfile/notes.txt': 'a folder',
      'node_modules/x/Dockerfile': 'COPY package.json ./'
    })

    expect(
      listDockerfilesWithout(folder, '.npm-extension.mjs').toSorted()
    ).toStrictEqual(['Dockerfile', 'apps/api/Dockerfile', 'lines.Dockerfile'])
  })
})

describe(warnAboutIgnoredFiles, () => {
  it('names the files that a commit would leave out', () => {
    const folder = createTestFolder({
      '.gitignore': '.*\n',
      '.npm-extension.mjs': '',
      'plutot.config.ts': ''
    })
    const warn = vi.spyOn(console, 'warn').mockReturnValue()
    const files = ['.npm-extension.mjs', 'plutot.config.ts']
    warnAboutIgnoredFiles(folder, files)
    run(folder, 'git', ['init', '-q'])
    warnAboutIgnoredFiles(folder, files)
    run(folder, 'git', ['add', '--force', '.npm-extension.mjs'])
    warnAboutIgnoredFiles(folder, files)

    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('git add --force .npm-extension.mjs`')
    )
  })
})
