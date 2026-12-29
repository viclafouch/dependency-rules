import { fileURLToPath } from 'node:url'
import { matchIsRecord, readManifest } from './manifest.ts'
import { compareVersions, OLDEST_VERSION, parseVersion } from './version.ts'

const readOldestNode = () => {
  const path = fileURLToPath(new URL('../package.json', import.meta.url))
  const { engines } = readManifest(path)

  return matchIsRecord(engines) && typeof engines.node === 'string'
    ? engines.node
    : ''
}

export const describeOldNode = (current = process.versions.node) => {
  const oldest = readOldestNode()
  const isOld =
    compareVersions(
      parseVersion(current, 0) ?? OLDEST_VERSION,
      parseVersion(oldest, 0) ?? OLDEST_VERSION
    ) < 0

  return isOld ? `it needs Node.js ${oldest}, and this is ${current}` : null
}
