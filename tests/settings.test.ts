import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import {
  aubeSettings,
  bunSettings,
  pnpmSettings
} from '../src/commands/settings.ts'
import { createTestFolder } from './helpers/temporary-folder.ts'

const ENTRY = 'node_modules/.pnpm-config/plutot/dist/pnpm.cjs'

const writePnpmfile = (
  files: Readonly<Record<string, string>>,
  version = '12.31.0'
) => {
  const folder = createTestFolder(files)
  const write = () => {
    pnpmSettings.write(folder, () => {
      return version
    })

    return readFileSync(join(folder, 'pnpm-workspace.yaml'), 'utf8')
  }
  const text = write()

  expect(write()).toBe(text)

  return text
}

describe('the pnpmfile setting', () => {
  it.each([
    ['', []],
    ['pnpmfile: mine.cjs\n', ['mine.cjs']],
    ['pnpmfile:\n  mine.cjs\n', ['mine.cjs']],
    ['"pnpmfile": "mine.cjs" # ours\n', ['mine.cjs']],
    ['pnpmfile: []\n', []],
    ['pnpmfile:\n', []],
    ['pnpmfile: [a.cjs, b.cjs,]\n', ['a.cjs', 'b.cjs']],
    ['pnpmfile: [\n  a.cjs,\n  b.cjs\n]\n', ['a.cjs', 'b.cjs']],
    ['pnpmfile:\n  - a.cjs\n  - b.cjs\n', ['a.cjs', 'b.cjs']],
    ['pnpmfile: # ours\n\n    # first\n    - a.cjs\n', ['a.cjs']],
    [`# pnpmfile: ${ENTRY}\n`, []]
  ])('comes first and keeps the files of %j', (setting, files) => {
    const text = writePnpmfile({
      'pnpm-workspace.yaml': `packages:\n  - apps/* # all\n${setting}catalog:\n  ms: 2\n`
    })

    expect(text).toContain('# all')
    expect(parse(text)).toStrictEqual({
      packages: ['apps/*'],
      catalog: { ms: 2 },
      pnpmfile: [ENTRY, ...files]
    })
  })

  it.each([
    ['{ packages: [apps/*] }\n', ['apps/*']],
    ['packages:\n  - apps/*\n...\n', ['apps/*']]
  ])('fits in %j', (yaml, packages) => {
    const text = writePnpmfile({ 'pnpm-workspace.yaml': yaml })

    expect(parse(text)).toStrictEqual({ packages, pnpmfile: [ENTRY] })
  })

  it.each([
    ['12.31.0', { '.pnpmfile.mjs': '', '.pnpmfile.cjs': '' }, '.pnpmfile.mjs'],
    ['10.34.10', { '.pnpmfile.mjs': '', '.pnpmfile.cjs': '' }, '.pnpmfile.cjs'],
    ['10.34.10', { '.npmrc': 'pnpmfile=./hooks.cjs\n' }, './hooks.cjs'],
    [
      '10.34.10',
      { '.npmrc': '  pnpmfile = "my hooks.cjs" ; ours\n' },
      'my hooks.cjs'
    ]
  ])('keeps the file that pnpm %s reads in %j', (version, files, used) => {
    expect(parse(writePnpmfile(files, version))).toStrictEqual({
      pnpmfile: [ENTRY, used]
    })
  })
})

describe('the scanner setting', () => {
  it('keeps the workspaces that aube read in package.json', () => {
    const folder = createTestFolder({
      'package.json': '{ "workspaces": ["apps/*"] }'
    })
    aubeSettings.write(folder, String)

    expect(
      parse(readFileSync(join(folder, 'aube-workspace.yaml'), 'utf8'))
    ).toStrictEqual({
      packages: ['apps/*'],
      securityScanner: './plutot.scanner.mjs'
    })
  })

  it.each([
    '[install]\nsecurity.scanner = "x"\n',
    '[ install.security ]\nscanner = "x"\n',
    '[install."security"]\nscanner = "x"\n',
    '[install]\nsecurity = { scanner = "x" }\n'
  ])('sees the other scanner in %j', (text) => {
    expect(
      bunSettings.findConflict(createTestFolder({ 'bunfig.toml': text }))
    ).toContain('one scanner alone')
  })

  it.each([
    [aubeSettings, 'aube-workspace.yaml', '{ packages: [apps/*] }\n'],
    [bunSettings, 'bunfig.toml', '[install]\nexact = true']
  ])('goes in once, and is no conflict after (%#)', (settings, file, text) => {
    const folder = createTestFolder({ [file]: text })
    const write = () => {
      settings.write(folder, String)

      return readFileSync(join(folder, file), 'utf8')
    }
    const written = write()

    expect(written).toContain('plutot')
    expect(write()).toBe(written)
    expect(settings.findConflict(folder)).toBeNull()
  })
})
