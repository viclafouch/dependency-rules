import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { listAsked } from '../src/managers/command.ts'
import { NPM_OPTIONS_WITH_A_VALUE } from '../src/managers/npm-options.ts'
import { readManifest } from '../src/project/manifest.ts'

const BIN = join(import.meta.dirname, '../node_modules/.bin')

describe('the package managers of the tests', () => {
  it.each([
    ['aube', import.meta.resolve('@endevco/aube/package.json')],
    ['bun', import.meta.resolve('bun/package.json')],
    ['npm', import.meta.resolve('npm/package.json')]
  ])('run %s in the version of this repository', (name, manifestUrl) => {
    const { version } = readManifest(new URL(manifestUrl).pathname)

    expect(
      execFileSync(join(BIN, name), ['--version'], { encoding: 'utf8' })
    ).toContain(version)
  })
})

const OPTIONS_THAT_NAME_A_FOLDER = new Set(['prefix', 'workspace'])
const DEFINITIONS_SCHEMA = z.object({
  definitions: z.record(z.string(), z.object({ type: z.unknown() }))
})

const NAMES_OF_INSTALL = new Set(['install', 'install-test'])
const ALIASES_SCHEMA = z.object({
  aliases: z.record(z.string(), z.string())
})
const requireFromNpm = createRequire(import.meta.resolve('npm/package.json'))

const listOptionsWithAValue = () => {
  const { definitions } = DEFINITIONS_SCHEMA.parse(
    requireFromNpm('@npmcli/config/lib/definitions')
  )
  const names = Object.entries(definitions).flatMap(([name, { type }]) => {
    return [type].flat().includes(Boolean) ? [] : [name]
  })

  return new Set(names).difference(OPTIONS_THAT_NAME_A_FOLDER)
}

describe('the options of npm that take a value', () => {
  it('are those of the npm that is installed', () => {
    expect(NPM_OPTIONS_WITH_A_VALUE).toStrictEqual(listOptionsWithAValue())
  })
})

describe('the names that npm gives to its install command', () => {
  it('are all known, so that none is taken for a package', () => {
    const { aliases } = ALIASES_SCHEMA.parse(
      requireFromNpm('./lib/utils/cmd-list.js')
    )
    const names = Object.entries(aliases)
      .filter(([, command]) => {
        return NAMES_OF_INSTALL.has(command)
      })
      .map(([alias]) => {
        return alias
      })

    const taken = names.filter((name) => {
      const asked = listAsked({
        command: 'install',
        args: [name, 'zod'],
        shellDir: BIN,
        projectDir: BIN,
        workspaces: ['.']
      })

      return asked.length !== 1
    })

    expect(names).toContain('isntall')
    expect(taken).toStrictEqual([])
  })
})
