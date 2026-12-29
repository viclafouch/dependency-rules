import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { addPnpmfile, PNPM_ENTRY } from '../src/pnpmfile-setting.ts'

describe(addPnpmfile, () => {
  it.each([
    ['', []],
    ['pnpmfile: mine.cjs\n', ['mine.cjs']],
    ['pnpmfile: "mine.cjs" # ours\n', ['mine.cjs']],
    ['pnpmfile: [a.cjs, b.cjs]\n', ['a.cjs', 'b.cjs']],
    ['pnpmfile:\n  - a.cjs\n  - b.cjs\n', ['a.cjs', 'b.cjs']],
    ['pnpmfile:\n- a.cjs\n', ['a.cjs']],
    ['pnpmfile: # ours\n\n    # first\n    - a.cjs\n', ['a.cjs']]
  ])('comes first and keeps the files of %j', (setting, files) => {
    const settings = addPnpmfile(
      `packages:\n  - apps/*\n${setting}catalog:\n  ms: 2\n`,
      []
    )

    expect(parse(settings)).toStrictEqual({
      packages: ['apps/*'],
      catalog: { ms: 2 },
      pnpmfile: [PNPM_ENTRY, ...files]
    })
  })

  it('keeps the pnpmfile that pnpm reads by default', () => {
    expect(parse(addPnpmfile('', ['.pnpmfile.cjs']))).toStrictEqual({
      pnpmfile: [PNPM_ENTRY, '.pnpmfile.cjs']
    })
  })
})
