import { defineConfig, type UserConfig } from 'tsdown'

const shared = {
  dts: { generator: 'tsrs', typecheck: true },
  deps: {
    onlyBundle: [
      'baseline-browser-mapping',
      'browserslist',
      'caniuse-lite',
      'electron-to-chromium',
      'node-releases',
      'yaml'
    ]
  },
  // Nobody can update the copy of the data in dist, so its age is no news to them.
  define: { 'process.env.BROWSERSLIST_IGNORE_OLD_DATA': '"true"' },
  publint: { strict: true },
  attw: true,
  unused: { level: 'error' },
  failOnWarn: true,
  suppressWarnings: 'tsrs support is experimental'
} as const satisfies UserConfig

export default defineConfig([
  {
    ...shared,
    entry: {
      cli: 'src/cli.ts',
      index: 'src/index.ts',
      npm: 'src/managers/npm.ts',
      'pnpm-hooks': 'src/managers/pnpm-hooks.ts'
    }
  },
  {
    // The standalone pnpm 10 cannot load an ES module, whatever is in it.
    entry: { pnpm: 'src/managers/pnpm.ts' },
    format: 'cjs',
    dts: false,
    clean: false,
    plugins: [
      {
        name: 'keep-hooks-outside',
        resolveId: (id) => {
          return id === './pnpm-hooks.ts'
            ? { id: './pnpm-hooks.mjs', external: true }
            : null
        }
      }
    ]
  }
])
