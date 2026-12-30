import { join } from 'node:path'
import { PACKAGE_ROOT } from '#src/package-root.ts'
import { matchIsRecord, readManifest } from '#src/project/manifest.ts'
import {
  compareVersions,
  OLDEST_VERSION,
  parseVersion
} from '#src/project/version.ts'

const readOldestNode = () => {
  const { engines } = readManifest(join(PACKAGE_ROOT, 'package.json'))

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
