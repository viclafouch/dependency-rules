import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Rule } from './config.ts'
import { matchIsRecord } from './manifest.ts'
import { BROWSER_NAMES, type Needs } from './needs.ts'
import { parseVersion } from './version.ts'

type ParsedConfig = {
  lists: readonly string[]
  rules: readonly (readonly [string, Rule | 'off'])[]
}

const CONFIG_FILES = [
  'plutot.config.ts',
  'plutot.config.mts',
  'plutot.config.js',
  'plutot.config.mjs'
] as const satisfies readonly string[]
const CACHE_FOLDER = 'node_modules/.cache/plutot'
const FETCH_TIMEOUT_MS = 3000
const CONFIG_FIELDS = new Set(['extends', 'rules'])
const LIST_FIELDS = new Set(['$schema', 'rules'])
const RULE_FIELDS = new Set([
  'allowIn',
  'needs',
  'otherwise',
  'source',
  'use',
  'why'
])
const NEEDS_FIELDS = new Set(['browsers', 'node'])
const BROWSERS_FIELDS = new Set<string>(BROWSER_NAMES)

const matchIsOptionalText = (value: unknown): value is string | undefined => {
  return value === undefined || typeof value === 'string'
}

const matchIsOptionalTextList = (
  value: unknown
): value is readonly string[] | undefined => {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.every((item) => {
        return typeof item === 'string'
      }))
  )
}

const matchHasOnly = (
  value: Readonly<Record<string, unknown>>,
  fields: ReadonlySet<string>
) => {
  return Object.keys(value).every((field) => {
    return fields.has(field)
  })
}

const matchIsVersion = (value: unknown) => {
  return typeof value === 'string' && parseVersion(value, 0) !== null
}

const matchIsNeeds = (value: unknown): value is Needs => {
  if (!matchIsRecord(value) || !matchHasOnly(value, NEEDS_FIELDS)) {
    return false
  }

  const { node, browsers } = value

  return (
    (node === undefined || matchIsVersion(node)) &&
    (browsers === undefined ||
      (matchIsRecord(browsers) &&
        matchHasOnly(browsers, BROWSERS_FIELDS) &&
        Object.values(browsers).every(matchIsVersion)))
  )
}

const matchIsRule = (value: unknown): value is Rule => {
  return (
    matchIsRecord(value) &&
    matchHasOnly(value, RULE_FIELDS) &&
    matchIsOptionalText(value.use) &&
    matchIsOptionalText(value.otherwise) &&
    (value.needs === undefined || matchIsNeeds(value.needs)) &&
    matchIsOptionalText(value.why) &&
    matchIsOptionalText(value.source) &&
    matchIsOptionalTextList(value.allowIn)
  )
}

const parseConfig = (config: unknown, source: string): ParsedConfig => {
  if (
    !matchIsRecord(config) ||
    !matchHasOnly(config, CONFIG_FIELDS) ||
    !matchIsOptionalTextList(config.extends) ||
    !matchIsRecord(config.rules ?? {})
  ) {
    throw new Error(
      `${source}: expected { extends?: string[], rules?: { [package]: rule } }`
    )
  }

  const rules = Object.entries(config.rules ?? {}).map(([name, rule]) => {
    if (rule !== 'off' && !matchIsRule(rule)) {
      throw new Error(
        `${source}: the rule of "${name}" must be 'off', or { use, needs, otherwise, why, source, allowIn }`
      )
    }

    return [name, rule] as const
  })

  return { lists: config.extends ?? [], rules }
}

const parseList = (json: string, source: string) => {
  const list: unknown = JSON.parse(json)

  if (
    !matchIsRecord(list) ||
    !matchHasOnly(list, LIST_FIELDS) ||
    !matchIsRecord(list.rules)
  ) {
    throw new Error(`${source}: expected { "rules": { [package]: rule } }`)
  }

  return parseConfig({ rules: list.rules }, source)
}

const createFetchOptions = (): RequestInit => {
  return { redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
}

const LATEST_LISTS = new Map([
  [
    'recommended@latest',
    async () => {
      return fetch(
        'https://raw.githubusercontent.com/viclafouch/plutot/main/recommended.json',
        createFetchOptions()
      )
    }
  ],
  [
    'opinionated@latest',
    async () => {
      return fetch(
        'https://raw.githubusercontent.com/viclafouch/plutot/main/opinionated.json',
        createFetchOptions()
      )
    }
  ]
])

const keepLastAnswer = (file: string, json: string) => {
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, json)
  } catch {
    console.warn(`plutot cannot write ${file}`)
  }
}

const readBundledList = (name: string) => {
  const file = join(import.meta.dirname, `../${name}.json`)

  return parseList(readFileSync(file, 'utf8'), name)
}

const readLastAnswer = (file: string, name: string) => {
  try {
    return parseList(readFileSync(file, 'utf8'), name)
  } catch {
    return null
  }
}

const readLatestList = async (
  name: string,
  fetchList: () => Promise<Response>,
  projectDir: string
) => {
  const lastAnswerFile = join(projectDir, CACHE_FOLDER, `${name}.json`)

  try {
    const response = await fetchList()

    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status}`)
    }

    const json = await response.text()
    const list = parseList(json, name)
    keepLastAnswer(lastAnswerFile, json)

    return list
  } catch {
    return (
      readLastAnswer(lastAnswerFile, name) ??
      readBundledList(name.replace('@latest', ''))
    )
  }
}

const readList = async (name: string, projectDir: string) => {
  if (name === 'recommended' || name === 'opinionated') {
    return readBundledList(name)
  }

  const fetchList = LATEST_LISTS.get(name)

  if (fetchList === undefined) {
    throw new Error(
      `plutot cannot extend "${name}": use 'recommended' or 'opinionated', with '@latest' to read it again each time a new package comes in`
    )
  }

  return readLatestList(name, fetchList, projectDir)
}

const findConfigFile = (folder: string) => {
  return CONFIG_FILES.map((file) => {
    return join(folder, file)
  }).find((path) => {
    return existsSync(path)
  })
}

const listFoldersUp = (folder: string): string[] => {
  const parent = dirname(folder)

  return parent === folder ? [folder] : [folder, ...listFoldersUp(parent)]
}

export const findProjectDir = (start: string) => {
  return (
    listFoldersUp(start).find((folder) => {
      return findConfigFile(folder) !== undefined
    }) ?? start
  )
}

export const matchHasConfig = (projectDir: string) => {
  return findConfigFile(projectDir) !== undefined
}

const importConfig = async (
  projectDir: string,
  askedLists: readonly string[]
): Promise<ParsedConfig> => {
  const configFile = findConfigFile(projectDir)

  if (configFile === undefined && askedLists.length > 0) {
    return { lists: askedLists, rules: [] }
  }

  if (configFile === undefined) {
    throw new Error(`plutot found no ${CONFIG_FILES[0]}`)
  }

  const configModule: unknown = await import(pathToFileURL(configFile).href)

  const { lists, rules } = parseConfig(
    matchIsRecord(configModule) ? configModule.default : undefined,
    configFile
  )

  return { lists: askedLists.length > 0 ? askedLists : lists, rules }
}

const mergeRules = (known: Rule, rule: Rule): Rule => {
  if (rule.use === undefined) {
    return { ...known, ...rule }
  }

  const { needs: _needs, otherwise: _otherwise, ...kept } = known

  return { ...kept, ...rule }
}

export const loadRules = async (
  projectDir: string,
  askedLists: readonly string[] = []
) => {
  const config = await importConfig(projectDir, askedLists)
  const lists = await Promise.all(
    config.lists.map(async (name) => {
      return readList(name, projectDir)
    })
  )
  const rules = new Map<string, Rule | 'off'>()

  for (const [name, rule] of [...lists, config].flatMap((list) => {
    return list.rules
  })) {
    const known = rules.get(name)
    rules.set(
      name,
      rule === 'off' || known === 'off' || known === undefined
        ? rule
        : mergeRules(known, rule)
    )
  }

  return rules
}
