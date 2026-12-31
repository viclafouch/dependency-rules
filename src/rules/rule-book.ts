import { posix } from 'node:path'
import type { Dependency } from '#src/project/dependencies.ts'
import type { Permission, Rule, RuleEntry } from './config.ts'

export type RulesByName = ReadonlyMap<string, Rule | Permission>

export type Override = {
  workspaces: readonly string[]
  rules: readonly RuleEntry[]
}

export type RuleBook = {
  rules: RulesByName
  facts?: ReadonlySet<Rule | Permission>
  overrides?: readonly Override[]
  workspaces?: readonly string[]
  known?: ReadonlySet<string> | null
}

export const matchIsPermission = (
  rule: Rule | Permission | undefined
): rule is Permission => {
  return rule !== undefined && 'isAllowed' in rule
}

const replaceRule = (known: Rule, rule: Rule): Rule => {
  const { why, source, allowFrom } = known

  return rule.use === undefined || known.use === undefined
    ? rule
    : {
        ...(why !== undefined && { why }),
        ...(source !== undefined && { source }),
        ...(allowFrom !== undefined && { allowFrom }),
        ...rule
      }
}

export const addRules = (
  rules: RulesByName,
  entries: Iterable<RuleEntry>
): RulesByName => {
  const merged = new Map(rules)

  for (const [name, rule] of entries) {
    const known = merged.get(name)
    merged.set(
      name,
      known === undefined || matchIsPermission(rule) || matchIsPermission(known)
        ? rule
        : replaceRule(known, rule)
    )
  }

  return merged
}

export const matchWorkspace = (pattern: string, workspace: string) => {
  const path = posix.join(pattern)

  if (/^\*{1,2}$/u.test(path)) {
    return true
  }

  const folder = path.replace(/\/(?:\*{1,2})?$/u, '')

  return /\/\*{1,2}$/u.test(path)
    ? workspace.startsWith(`${folder}/`)
    : workspace === folder
}

const toScope = (name: string) => {
  return `${name.split('/')[0]}/*`
}

const mergeRulesOf = (
  { rules, overrides = [] }: RuleBook,
  workspace: string
) => {
  const entries = overrides.flatMap((override) => {
    return override.workspaces.some((pattern) => {
      return matchWorkspace(pattern, workspace)
    })
      ? override.rules
      : []
  })

  return entries.length === 0 ? rules : addRules(rules, entries)
}

const RULES_OF_WORKSPACES = new WeakMap<RuleBook, Map<string, RulesByName>>()

export const readRulesOf = (book: RuleBook, workspace: string) => {
  const byWorkspace =
    RULES_OF_WORKSPACES.get(book) ?? new Map<string, RulesByName>()
  const rules = byWorkspace.get(workspace) ?? mergeRulesOf(book, workspace)
  byWorkspace.set(workspace, rules)
  RULES_OF_WORKSPACES.set(book, byWorkspace)

  return rules
}

export const findRule = ({ name }: Dependency, rules: RulesByName) => {
  return rules.get(name) ?? rules.get(toScope(name))
}

export const matchIsAllowed = ({ name }: Dependency, rules: RulesByName) => {
  return (
    matchIsPermission(rules.get(name)) ||
    matchIsPermission(rules.get(toScope(name)))
  )
}

export const listWhereAllowed = (dependency: Dependency, book: RuleBook) => {
  return (book.workspaces ?? []).flatMap((workspace) => {
    const rule = findRule(dependency, readRulesOf(book, workspace))

    return matchIsPermission(rule) ? [{ workspace, why: rule.why ?? '' }] : []
  })
}
