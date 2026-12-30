import { existsSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { describeOldNode } from '../src/managers/oldest-node.ts'
import { refuseInstall, rememberInstall } from '../src/managers/pnpm-hooks.ts'
import { readManifest } from '../src/project/manifest.ts'
import { createTestFolder } from './helpers/temporary-folder.ts'

const ROOT = join(import.meta.dirname, '..')
const manifest = readManifest(join(ROOT, 'package.json'))
const MANIFEST_SCHEMA = z.object({
  scripts: z.record(z.string(), z.string())
})
const ENTRY_SCHEMA = z.object({ hooks: z.record(z.string(), z.unknown()) })
const SCRIPTS_THAT_AN_INSTALL_RUNS = [
  'preinstall',
  'install',
  'postinstall',
  'preprepare',
  'prepare',
  'postprepare'
]

describe('what an install of this package does', () => {
  it('runs no script', () => {
    const { scripts } = MANIFEST_SCHEMA.parse(manifest)

    expect(
      SCRIPTS_THAT_AN_INSTALL_RUNS.filter((name) => {
        return Object.hasOwn(scripts, name)
      })
    ).toStrictEqual([])
  })

  it.each(['dependencies', 'optionalDependencies', 'peerDependencies'])(
    'brings nothing else in %s',
    (section) => {
      expect(manifest).not.toHaveProperty(section)
    }
  )

  it('gives pnpm no hook on a package or on a setting', () => {
    const entry: unknown = createRequire(import.meta.url)('../dist/pnpm.cjs')
    const { hooks } = ENTRY_SCHEMA.parse(entry)

    expect(Object.keys(hooks)).toStrictEqual([
      'preResolution',
      'afterAllResolved'
    ])
  })

  it('leaves the lockfile of pnpm as it is', async () => {
    const lockfileDir = createTestFolder()
    const lockfile = {
      importers: { '.': { dependencies: { ms: '2.1.3' } } },
      packages: { 'ms@2.1.3': {} }
    }
    const before = structuredClone(lockfile)
    writeFileSync(
      join(lockfileDir, 'plutot.config.mjs'),
      'export default { extends: ["recommended"] }'
    )
    rememberInstall({ lockfileDir, wantedLockfile: null })

    await expect(refuseInstall(lockfile)).resolves.toBe(lockfile)
    expect(lockfile).toStrictEqual(before)
  })

  it.each(['..', '../apps', '.'])(
    'deletes nothing outside node_modules for a package under the name "%s"',
    async (alias) => {
      const lockfileDir = createTestFolder({
        'apps/notes.txt': 'mine',
        'node_modules/ms/index.js': '',
        'plutot.config.mjs': 'export default { rules: { moment: {} } }'
      })
      rememberInstall({ lockfileDir, wantedLockfile: null })
      const lockfile = {
        importers: { '.': { dependencies: { [alias]: 'moment@2.0.0' } } }
      }

      await expect(refuseInstall(lockfile)).rejects.toThrow('✗ moment')
      expect(existsSync(join(lockfileDir, 'apps/notes.txt'))).toBe(true)
      expect(existsSync(join(lockfileDir, 'node_modules/ms'))).toBe(true)
    }
  )
})

describe(describeOldNode, () => {
  it.each(['18.20.8', '20.11.1', '22.17.1'])('turns %s down', (version) => {
    expect(describeOldNode(version)).toContain(`this is ${version}`)
  })

  it.each(['22.18.0', '24.0.0', '26.1.0'])('takes %s', (version) => {
    expect(describeOldNode(version)).toBeNull()
  })
})
