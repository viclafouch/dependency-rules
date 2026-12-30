import { matchIsRecord } from '#src/project/manifest.ts'
import { BROWSER_NAMES, type Needs } from '#src/project/needs.ts'
import { matchIsPackageName } from '#src/project/specifier.ts'
import { parseVersion } from '#src/project/version.ts'
import { printList } from '#src/text/print-list.ts'
import type { Rule } from './config.ts'

export type ParsedConfig = {
  lists: readonly string[]
  allowOnly?: readonly string[]
  rules: readonly (readonly [string, Rule | 'allow'])[]
}

const CONFIG_FIELDS = ['allowOnly', 'extends', 'rules'] as const
const LIST_FIELDS = ['$schema', 'rules'] as const
const RULE_FIELDS = [
  'allowFrom',
  'allowIn',
  'builtIn',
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
    return "must be 'allow', or an object such as { use: 'fetch', why: 'It is built in.' }"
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

  if (rule.builtIn !== undefined && typeof rule.builtIn !== 'boolean') {
    return 'needs true or false in "builtIn"'
  }

  if (!matchIsOptionalTextList(rule.allowIn)) {
    return `needs a list of folders in "allowIn", such as ['apps/web']`
  }

  if (
    !matchIsOptionalTextList(rule.allowFrom) ||
    rule.allowFrom?.some((host) => {
      return URL.parse(`https://${host}`)?.host !== host
    })
  ) {
    return `needs a list of hosts in "allowFrom", such as ['cdn.example.com']`
  }

  return matchIsNeeds(rule.needs)
    ? undefined
    : `needs versions in "needs", such as { node: '22.17', browsers: { chrome: '120', firefox: '121', safari: '17.2' } }`
}

const matchIsRule = (rule: unknown): rule is Rule | 'allow' => {
  return rule === 'allow' || findProblemOfRule(rule) === undefined
}

const checkName = (name: string, source: string) => {
  if (!matchIsPackageName(name) && !WHOLE_SCOPE.test(name)) {
    throw new Error(
      `${source}: "${name}" is not a package name. Write the whole name, or a whole scope such as "@acme/*"`
    )
  }
}

const parseRules = (rules: unknown, source: string) => {
  if (!matchIsRecord(rules)) {
    throw new Error(
      `${source}: "rules" must be an object, such as { axios: { use: 'fetch' } }`
    )
  }

  return Object.entries(rules).map(([name, rule]) => {
    checkName(name, source)

    if (!matchIsRule(rule)) {
      throw new Error(
        `${source}: the rule of "${name}" ${findProblemOfRule(rule)}`
      )
    }

    return [name, rule] as const
  })
}

export const parseConfig = (config: unknown, source: string): ParsedConfig => {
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

  if (!matchIsOptionalTextList(config.allowOnly)) {
    throw new Error(`${source}: "allowOnly" must be a list, such as ['zod']`)
  }

  for (const name of config.allowOnly ?? []) {
    checkName(name, source)
  }

  return {
    lists: config.extends ?? [],
    allowOnly: config.allowOnly,
    rules: parseRules(config.rules ?? {}, source)
  }
}

const parseJson = (json: string, source: string) => {
  try {
    const list: unknown = JSON.parse(json)

    return matchIsRecord(list) ? list : {}
  } catch (error) {
    throw new Error(`plutot cannot read the list "${source}": it is no JSON`, {
      cause: error
    })
  }
}

export const parseList = (json: string, source: string): ParsedConfig => {
  const list = parseJson(json, source)

  if (
    list.rules === undefined ||
    findUnknownField(list, LIST_FIELDS) !== undefined
  ) {
    throw new Error(`${source}: expected { "rules": { [package]: rule } }`)
  }

  return { lists: [], rules: parseRules(list.rules, source) }
}
