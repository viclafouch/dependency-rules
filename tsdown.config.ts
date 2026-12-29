import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts', 'src/npm.ts', 'src/pnpm.ts', 'src/cli.ts'],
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
})
