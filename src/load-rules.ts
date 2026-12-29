import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Rule } from './config.ts'
import { matchIsRecord } from './manifest.ts'
import { BROWSER_NAMES, type Needs } from './needs.ts'
import { printList } from './print-list.ts'
import { matchIsPackageName } from './specifier.ts'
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
const CONFIG_FIELDS = ['extends', 'rules'] as const
const LIST_FIELDS = ['$schema', 'rules'] as const
const RULE_FIELDS = [
  'allowIn',
  'needs',
  'otherwise',
  'source',
  'use',
  'why'
] as const
const RULE_TEXTS = ['otherwise', 'source', 'use', 'why'] as const
const NEEDS_FIELDS = ['browsers', 'node'] as const
const WHOLE_SCOPE = /^@[\w.~-]+\/\*$/u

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

const findUnknownField = (value: object, fields: readonly string[]) => {
  const unknown = Object.keys(value).find((field) => {
    return !fields.includes(field)
  })

  return unknown === undefined
    ? undefined
    : `has no field "${unknown}": it takes ${printList(fields)}`
}

const matchIsVersion = (value: unknown) => {
  return typeof value === 'string' && parseVersion(value, 0) !== null
}

const matchIsNeeds = (value: unknown): value is Needs | undefined => {
  if (value === undefined) {
    return true
  }

  if (
    !matchIsRecord(value) ||
    findUnknownField(value, NEEDS_FIELDS) !== undefined
  ) {
    return false
  }

  const { node, browsers } = value

  return (
    (node === undefined || matchIsVersion(node)) &&
    (browsers === undefined ||
      (matchIsRecord(browsers) &&
        findUnknownField(browsers, BROWSER_NAMES) === undefined &&
        Object.values(browsers).every(matchIsVersion)))
  )
}

const findProblemOfRule = (rule: unknown) => {
  if (!matchIsRecord(rule)) {
    return "must be 'off', or an object such as { use: 'fetch', why: 'It is built in.' }"
  }

  const unknownField = findUnknownField(rule, RULE_FIELDS)

  if (unknownField !== undefined) {
    return unknownField
  }

  const wrongText = RULE_TEXTS.find((field) => {
    return !matchIsOptionalText(rule[field])
  })

  if (wrongText !== undefined) {
    return `needs a text in "${wrongText}"`
  }

  if (!matchIsOptionalTextList(rule.allowIn)) {
    return `needs a list of folders in "allowIn", such as ['apps/web']`
  }

  return matchIsNeeds(rule.needs)
    ? undefined
    : `needs versions in "needs", such as { node: '22.17', browsers: { chrome: '120', firefox: '121', safari: '17.2' } }`
}

const matchIsRule = (rule: unknown): rule is Rule | 'off' => {
  return rule === 'off' || findProblemOfRule(rule) === undefined
}

const parseRules = (rules: unknown, source: string) => {
  if (!matchIsRecord(rules)) {
    throw new Error(
      `${source}: "rules" must be an object, such as { axios: { use: 'fetch' } }`
    )
  }

  return Object.entries(rules).map(([name, rule]) => {
    if (!matchIsPackageName(name) && !WHOLE_SCOPE.test(name)) {
      throw new Error(
        `${source}: "${name}" is no package. A rule names one, or a whole scope such as "@acme/*"`
      )
    }

    if (!matchIsRule(rule)) {
      throw new Error(
        `${source}: the rule of "${name}" ${findProblemOfRule(rule)}`
      )
    }

    return [name, rule] as const
  })
}

const parseConfig = (config: unknown, source: string): ParsedConfig => {
  if (!matchIsRecord(config)) {
    throw new Error(
      `${source} must have \`export default defineConfig({ … })\``
    )
  }

  const unknownField = findUnknownField(config, CONFIG_FIELDS)

  if (unknownField !== undefined) {
    throw new Error(`${source} ${unknownField}`)
  }

  if (!matchIsOptionalTextList(config.extends)) {
    throw new Error(
      `${source}: "extends" must be a list, such as ['recommended']`
    )
  }

  return {
    lists: config.extends ?? [],
    rules: parseRules(config.rules ?? {}, source)
  }
}

const parseList = (json: string, source: string): ParsedConfig => {
  const list: unknown = JSON.parse(json)

  if (
    !matchIsRecord(list) ||
    findUnknownField(list, LIST_FIELDS) !== undefined
  ) {
    throw new Error(`${source}: expected { "rules": { [package]: rule } }`)
  }

  return { lists: [], rules: parseRules(list.rules, source) }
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

const keepLastAnswer = (file: string, json: string, projectDir: string) => {
  if (!existsSync(join(projectDir, 'node_modules'))) {
    return
  }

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
    keepLastAnswer(lastAnswerFile, json, projectDir)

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

export const findConfigFile = (folder: string) => {
  return CONFIG_FILES.map((file) => {
    return join(folder, file)
  }).find((path) => {
    return existsSync(path)
  })
}

const listFoldersOfRepository = (folder: string): string[] => {
  const parent = dirname(folder)

  return parent === folder || existsSync(join(folder, '.git'))
    ? [folder]
    : [folder, ...listFoldersOfRepository(parent)]
}

export const findRepositoryDir = (start: string) => {
  return (
    listFoldersOfRepository(start).find((folder) => {
      return existsSync(join(folder, '.git'))
    }) ?? start
  )
}

export const findProjectDir = (start: string) => {
  return (
    listFoldersOfRepository(start).find((folder) => {
      return findConfigFile(folder) !== undefined
    }) ?? start
  )
}

export const matchHasConfig = (projectDir: string) => {
  return findConfigFile(projectDir) !== undefined
}

const importConfigFile = async (file: string) => {
  try {
    const configModule: unknown = await import(pathToFileURL(file).href)

    return matchIsRecord(configModule) ? await configModule.default : null
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)

    throw new Error(`plutot cannot read ${basename(file)}: ${reason}`, {
      cause: error
    })
  }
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

  const { lists, rules } = parseConfig(
    await importConfigFile(configFile),
    basename(configFile)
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
