import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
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
