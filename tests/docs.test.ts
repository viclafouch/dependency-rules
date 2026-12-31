import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { matchIsRecord } from '../src/project/manifest.ts'
import { parseConfig, parseList } from '../src/rules/parse-config.ts'

const ROOT = join(import.meta.dirname, '..')
const FILES = [
  'README.md',
  'skills/plutot/SKILL.md',
  'website/snippets/config-short.txt',
  ...globSync('website/docs/*.md', { cwd: ROOT })
]
const CONFIG = /^export default defineConfig\((?<config>\{.*?\})\)$/gmsu
const SHARED_LIST =
  /```json\n(?<list>\{\n {2}"(?:replace|block|allow)".*?)```/gsu

const findExamples = (pattern: RegExp, group: string) => {
  return FILES.flatMap((file) => {
    const text = readFileSync(join(ROOT, file), 'utf8')

    return [...text.matchAll(pattern)].map(({ groups, index }) => {
      const line = text.slice(0, index).split('\n').length

      return { place: `${file}:${line}`, example: groups?.[group] ?? '' }
    })
  })
}

const importExample = async (example: string) => {
  const code = encodeURIComponent(`export default ${example}`)
  const configModule: unknown = await import(`data:text/javascript,${code}`)

  return matchIsRecord(configModule) ? configModule.default : null
}

describe('the prompt to paste', () => {
  it('is the same in the README and on the website', () => {
    const [readme = '', prompt = ''] = [
      'README.md',
      'website/snippets/prompt.txt'
    ].map((file) => {
      return readFileSync(join(ROOT, file), 'utf8')
    })

    expect(readme).toContain(`\`\`\`text\n${prompt}\`\`\``)
  })
})

describe('the examples of the docs', () => {
  it('are there to be read, in the page of the config first', () => {
    const places = findExamples(CONFIG, 'config').map(({ place }) => {
      return place.split(':', 1).join('')
    })

    expect(places).toContain('website/docs/config.md')
    expect(places).toContain('README.md')
  })

  it.each(findExamples(CONFIG, 'config'))(
    'is a config that plutot reads, at $place',
    async ({ example, place }) => {
      const config = await importExample(example)

      expect(Object.keys(parseConfig(config, place))).toContain('rules')
    }
  )

  it.each(findExamples(SHARED_LIST, 'list'))(
    'is a list that plutot reads, at $place',
    ({ example, place }) => {
      expect(parseList(example, place)).not.toHaveLength(0)
    }
  )
})
