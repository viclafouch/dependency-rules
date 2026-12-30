import { matchIsRecord } from '#src/project/manifest.ts'
import { BROWSER_NAMES, type Needs } from '#src/project/needs.ts'
import { matchIsPackageName } from '#src/project/specifier.ts'
import { parseVersion } from '#src/project/version.ts'
import { printList } from '#src/text/print-list.ts'
import type { Choices, Config, Replacement, RuleEntry } from './config.ts'
import type { Override } from './rule-book.ts'

type ParsedConfig = Required<
  Pick<Config, 'extends' | 'recommended' | 'newPackages'>
> & {
  rules: readonly RuleEntry[]
  overrides: readonly Override[]
}

const VERBS = ['replace', 'block', 'allow'] as const
const CONFIG_FIELDS = [
  ...VERBS,
  'newPackages',
  'overrides',
  'extends',
  'recommended'
] as const
const LIST_FIELDS = ['$schema', ...VERBS] as const
const OVERRIDE_FIELDS = ['workspaces', ...VERBS] as const
const PERMISSION_FIELDS = ['name', 'why'] as const
const REPLACEMENT_FIELDS = [
  'allowFrom',
  'builtIn',
  'needs',
  'otherwise',
  'source',
  'why',
  'with'
] as const
const REPLACEMENT_TEXTS = ['otherwise', 'source', 'why'] as const
const NEEDS_FIELDS = ['browsers', 'node'] as const
const WHOLE_SCOPE = /^@[\w.~-]+\/\*$/u

const matchIsOptionalText = (value: unknown): value is string | undefined => {
  return value === undefined || typeof value === 'string'
}

const matchIsTextList = (value: unknown): value is readonly string[] => {
  return (
    Array.isArray(value) &&
    value.every((item) => {
      return typeof item === 'string'
    })
  )
}

const matchIsOptionalTextList = (
  value: unknown
): value is readonly string[] | undefined => {
  return value === undefined || matchIsTextList(value)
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

const LETS_IN = new Set(['allow', 'off'])
const WORKSPACE_PATTERN =
  /^(?:\*{1,2}|(?!\/)(?!.*\.\.)[^*?{}[\]!]+(?:\/\*{1,2})?)$/u

const findProblemOfText = (text: string) => {
  if (text.trim() === '') {
    return 'is empty: name what to use instead'
  }

  return LETS_IN.has(text)
    ? `is '${text}': to let the package in, put its name in "allow"`
    : null
}

const findProblemOfReplacement = (replacement: unknown) => {
  if (typeof replacement === 'string') {
    return findProblemOfText(replacement)
  }

  if (!matchIsRecord(replacement)) {
    return "must be a text such as 'fetch', or an object such as { with: 'fetch', why: 'It is built in.' }"
  }

  const unknownField = findUnknownField(replacement, REPLACEMENT_FIELDS)

  if (unknownField !== undefined) {
    return unknownField
  }

  if (typeof replacement.with !== 'string') {
    return `needs a text in "with", such as { with: 'fetch' }`
  }

  const problemOfText = findProblemOfText(replacement.with)

  if (problemOfText !== null) {
    return problemOfText
  }

  const wrongText = REPLACEMENT_TEXTS.find((field) => {
    return !matchIsOptionalText(replacement[field])
  })

  if (wrongText !== undefined) {
    return `needs a text in "${wrongText}"`
  }

  if (
    replacement.builtIn !== undefined &&
    typeof replacement.builtIn !== 'boolean'
  ) {
    return 'needs true or false in "builtIn"'
  }

  if (
    !matchIsOptionalTextList(replacement.allowFrom) ||
    replacement.allowFrom?.some((host) => {
      return URL.parse(`https://${host}`)?.host !== host
    })
  ) {
    return `needs a list of hosts in "allowFrom", such as ['cdn.example.com']`
  }

  return matchIsNeeds(replacement.needs)
    ? null
    : `needs versions in "needs", such as { node: '22.17', browsers: { chrome: '120', firefox: '121', safari: '17.2' } }`
}

const matchIsReplacement = (
  replacement: unknown
): replacement is string | Replacement => {
  return findProblemOfReplacement(replacement) === null
}

const checkName = (name: string, source: string) => {
  if (!matchIsPackageName(name) && !WHOLE_SCOPE.test(name)) {
    throw new Error(
      `${source}: "${name}" is not a package name. Write the whole name, or a whole scope such as "@acme/*"`
    )
  }
}

const parseReplace = (replace: unknown, source: string): RuleEntry[] => {
  if (!matchIsRecord(replace)) {
    throw new Error(
      `${source}: "replace" must be an object, such as { axios: 'fetch' }`
    )
  }

  return Object.entries(replace).map(([name, replacement]) => {
    if (!matchIsReplacement(replacement)) {
      throw new Error(
        `${source}: the replacement of "${name}" ${findProblemOfReplacement(replacement)}`
      )
    }

    if (typeof replacement === 'string') {
      return [name, { use: replacement }]
    }

    const { with: use, ...details } = replacement

    return [name, { use, ...details }]
  })
}

const parseBlock = (block: unknown, source: string): RuleEntry[] => {
  if (!matchIsRecord(block)) {
    throw new Error(
      `${source}: "block" must be an object, such as { lodash: 'We are leaving it.' }`
    )
  }

  return Object.entries(block).map(([name, why]) => {
    if (typeof why !== 'string' || why.trim() === '') {
      throw new Error(
        `${source}: say why "${name}" is in "block", in a text that your team and your agents read`
      )
    }

    return [name, { why }]
  })
}

const parseAllow = (allow: unknown, source: string): RuleEntry[] => {
  if (!Array.isArray(allow)) {
    throw new TypeError(`${source}: "allow" must be a list, such as ['zod']`)
  }

  return allow.map((item: unknown) => {
    if (typeof item === 'string') {
      return [item, { isAllowed: true }]
    }

    if (!matchIsRecord(item) || typeof item.name !== 'string') {
      throw new Error(
        `${source}: "allow" takes names, or objects such as { name: 'ts-node', why: 'NestJS needs it.' }`
      )
    }

    const { name, why } = item
    const unknownField = findUnknownField(item, PERMISSION_FIELDS)

    if (unknownField !== undefined) {
      throw new Error(`${source}: "${name}", in "allow", ${unknownField}`)
    }

    if (typeof why !== 'string' || why.trim() === '') {
      throw new Error(
        `${source}: say why "${name}" is in "allow", or write its name alone`
      )
    }

    return [name, { isAllowed: true, why }]
  })
}

const parseChoices = (
  { replace = {}, block = {}, allow = [] }: Record<keyof Choices, unknown>,
  source: string
) => {
  const byVerb = {
    replace: parseReplace(replace, source),
    block: parseBlock(block, source),
    allow: parseAllow(allow, source)
  }
  const verbs = new Map<string, string>()

  for (const verb of VERBS) {
    for (const [name] of byVerb[verb]) {
      checkName(name, source)
      const other = verbs.get(name)

      if (other !== undefined && other !== verb) {
        throw new Error(
          `${source}: "${name}" is in "${other}" and in "${verb}". Keep one.`
        )
      }

      verbs.set(name, verb)
    }
  }

  return VERBS.flatMap((verb) => {
    return byVerb[verb]
  })
}

const parseOverrides = (overrides: unknown, source: string): Override[] => {
  if (!Array.isArray(overrides)) {
    throw new TypeError(
      `${source}: "overrides" must be a list, such as [{ workspaces: ['apps/web'], allow: ['zod'] }]`
    )
  }

  return overrides.map((override: unknown) => {
    const where = `${source}, in "overrides"`

    if (
      !matchIsRecord(override) ||
      !matchIsTextList(override.workspaces) ||
      override.workspaces.length === 0
    ) {
      throw new Error(
        `${where}: each one needs a list of folders in "workspaces", such as ['apps/web']`
      )
    }

    const unknownField = findUnknownField(override, OVERRIDE_FIELDS)

    if (unknownField !== undefined) {
      throw new Error(`${where}: one ${unknownField}`)
    }

    const { replace, block, allow, workspaces } = override
    const wrongPattern = workspaces.find((pattern) => {
      return !WORKSPACE_PATTERN.test(pattern)
    })

    if (wrongPattern !== undefined) {
      throw new Error(
        `${where}: "${wrongPattern}" is not a folder. Write one such as 'apps/web', 'apps/*' for those inside, or '*' for all`
      )
    }

    return { workspaces, rules: parseChoices({ replace, block, allow }, where) }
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

  const {
    replace,
    block,
    allow,
    newPackages = 'allow',
    overrides = [],
    extends: lists = [],
    recommended = true
  } = config

  if (newPackages !== 'allow' && newPackages !== 'ask') {
    throw new Error(`${source}: "newPackages" is 'allow' or 'ask'`)
  }

  if (!matchIsTextList(lists)) {
    throw new Error(
      `${source}: "extends" must be a list of the names of packages, such as ['@acme/plutot-config']`
    )
  }

  if (typeof recommended !== 'boolean' && recommended !== 'latest') {
    throw new Error(`${source}: "recommended" is true, false or 'latest'`)
  }

  return {
    newPackages,
    recommended,
    extends: lists,
    rules: parseChoices({ replace, block, allow }, source),
    overrides: parseOverrides(overrides, source)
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

export const parseList = (json: string, source: string) => {
  const list = parseJson(json, source)
  const { replace, block, allow } = list
  const isEmpty = VERBS.every((verb) => {
    return list[verb] === undefined
  })

  if (isEmpty || findUnknownField(list, LIST_FIELDS) !== undefined) {
    throw new Error(
      `${source}: a list takes ${printList(VERBS)}, such as { "replace": { "axios": "fetch" } }`
    )
  }

  return parseChoices({ replace, block, allow }, source)
}
