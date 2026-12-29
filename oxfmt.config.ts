import { defineConfig } from 'oxfmt'
import { oxfmtConfig } from '@viclafouch/oxc-config/formatting'

export default defineConfig({
  ...oxfmtConfig,
  // Release Please writes it in its own format.
  ignorePatterns: [
    ...oxfmtConfig.ignorePatterns,
    '.release-please-manifest.json'
  ]
})
