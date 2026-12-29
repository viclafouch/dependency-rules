import { readFileSync } from 'node:fs'

export const matchIsRecord = (
  value: unknown
): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const parseManifest = (json: string, source: string) => {
  try {
    const manifest: unknown = JSON.parse(json.replace(/^\uFEFF/u, ''))

    return matchIsRecord(manifest) ? manifest : {}
  } catch (error) {
    throw new Error(`plutot cannot read ${source}`, { cause: error })
  }
}

export const parseTolerantly = (json: string | null | undefined) => {
  try {
    return parseManifest(json ?? '{}', 'a package.json')
  } catch {
    return {}
  }
}

export const readManifest = (path: string) => {
  return parseManifest(readFileSync(path, 'utf8'), path)
}

export const readVersion = (value: unknown) => {
  const version = matchIsRecord(value) ? value.version : value

  return typeof version === 'string' ? version : ''
}
