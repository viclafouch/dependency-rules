import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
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

const listOptionsWithAValue = () => {
  const requireFromNpm = createRequire(import.meta.resolve('npm/package.json'))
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
