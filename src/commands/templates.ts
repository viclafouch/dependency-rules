export const CONFIG = `import { defineConfig } from 'plutot'

export default defineConfig({
  replace: {},
  allow: []
})
`

const createBootstrap = (path: string, fallback: string) => {
  return `await import('${path}').catch((error) => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') {
    throw error
  }

  // The first install of a fresh clone runs before this package is there.
  return ${fallback}
})`
}

export const AUBE_SCANNER = `export const { scanner } = ${createBootstrap(
  'plutot',
  "{ scanner: { version: '1', scan: async () => [] } }"
)}
`
export const NPM_EXTENSION = `const { refuseNewPackages } = ${createBootstrap(
  'plutot/npm',
  '{ refuseNewPackages: () => {} }'
)}

await refuseNewPackages(import.meta.dirname)

export const transformManifest = (manifest) => manifest
`
