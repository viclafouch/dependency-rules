import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { z } from 'zod'

const PACKAGE_ROOT = join(import.meta.dirname, '../..')
const MANIFEST_SCHEMA = z.looseObject({ name: z.string(), version: z.string() })
const ADDRESS_SCHEMA = z.object({ port: z.number() })
const NOT_FOUND = 404
const COMPANY_RULES =
  '{ "rules": { "optional-peer": { "use": "our own peer" } } }'

const EMPTY_PACKAGES = [
  { name: 'moment', dependencies: {} },
  { name: '@types/moment', dependencies: {} },
  { name: 'moment-timezone', dependencies: { moment: '^2.0.0' } },
  { name: 'ms', dependencies: {} },
  {
    name: 'optional-peer',
    dependencies: {},
    peerDependencies: { moment: '^2.0.0' },
    peerDependenciesMeta: { moment: { optional: true } }
  },
  { name: 'tailwind-merge', dependencies: {} },
  {
    name: '@acme/plutot-config',
    dependencies: {},
    main: 'rules.json'
  }
]

const packEmptyPackage = (
  fields: (typeof EMPTY_PACKAGES)[number],
  sandboxFolder: string
) => {
  const folder = join(sandboxFolder, 'registry', fields.name)
  const manifest = { main: 'index.js', ...fields, version: '2.0.0' }
  mkdirSync(join(folder, 'package'), { recursive: true })
  writeFileSync(join(folder, 'package/package.json'), JSON.stringify(manifest))
  writeFileSync(join(folder, 'package/index.js'), '')
  writeFileSync(join(folder, 'package/rules.json'), COMPANY_RULES)

  return {
    manifest,
    tarball: execFileSync('tar', ['cz', '-C', folder, 'package'])
  }
}

const packThisPackage = (sandboxFolder: string) => {
  const file = join(sandboxFolder, 'package.tgz')
  execFileSync(
    'pnpm',
    ['pack', '--config.ignore-scripts=true', '--out', file],
    { cwd: PACKAGE_ROOT }
  )
  const manifest = MANIFEST_SCHEMA.parse(
    JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'))
  )

  return { manifest, tarball: readFileSync(file) }
}

export const startRegistry = async (folder: string) => {
  const published = [
    packThisPackage(folder),
    ...EMPTY_PACKAGES.map((fields) => {
      return packEmptyPackage(fields, folder)
    })
  ]
  const server = createServer((request, response) => {
    const [name, file] = decodeURIComponent(request.url ?? '')
      .replace(/^\/+/u, '')
      .split('/-/')
    const found = published.find(({ manifest }) => {
      return manifest.name === name
    })

    if (found === undefined) {
      response.writeHead(NOT_FOUND).end('{}')
      return
    }

    const { manifest, tarball } = found

    if (file !== undefined) {
      response.end(tarball)
      return
    }

    const dist = {
      tarball: `http://${request.headers.host}/${manifest.name}/-/package.tgz`,
      integrity: `sha512-${createHash('sha512').update(tarball).digest('base64')}`
    }
    response.setHeader('content-type', 'application/json').end(
      JSON.stringify({
        name: manifest.name,
        'dist-tags': { latest: manifest.version },
        time: { [manifest.version]: '2026-01-01T00:00:00.000Z' },
        versions: { [manifest.version]: { ...manifest, dist } }
      })
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = ADDRESS_SCHEMA.parse(server.address())

  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => {
      server.close()
    }
  }
}
