import { isDeepStrictEqual } from 'node:util'
import { parse, parseDocument, stringify } from 'yaml'
import { matchIsRecord } from '#src/project/manifest.ts'

type Value = string | readonly string[]

export const readYaml = (text: string): Record<string, unknown> => {
  try {
    const content: unknown = parse(text)

    return matchIsRecord(content) ? content : {}
  } catch {
    return {}
  }
}

export const setYamlField = (text: string, key: string, value: Value) => {
  const wanted = { ...readYaml(text), [key]: value }
  const gap = text === '' || text.endsWith('\n') ? '' : '\n'
  const appended = `${text}${gap}\n${stringify({ [key]: value })}`

  if (isDeepStrictEqual(readYaml(appended), wanted)) {
    return appended
  }

  const document = parseDocument(text)
  document.set(key, value)

  return document.toString({ lineWidth: 0 })
}
