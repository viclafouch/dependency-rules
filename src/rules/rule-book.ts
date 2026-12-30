import { posix } from 'node:path'
import type { Dependency } from '#src/project/dependencies.ts'
import type { Rule, RuleEntry } from './config.ts'

export type RulesByName = ReadonlyMap<string, Rule | 'allow'>

export type Override = {
  workspaces: readonly string[]
  rules: readonly RuleEntry[]
}

export type RuleBook = {
  rules: RulesByName
  overrides?: readonly Override[]
  known?: ReadonlySet<string> | null
}

const replaceRule = (
  { builtIn: _builtIn, needs: _needs, otherwise: _otherwise, ...kept }: Rule,
  { use, ...rule }: Rule
): Rule => {
  return use === undefined ? rule : { ...kept, use, ...rule }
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
      rule === 'allow' || known === 'allow' || known === undefined
        ? rule
        : replaceRule(known, rule)
    )
  }

  return merged
}

const matchWorkspace = (pattern: string, workspace: string) => {
  const folder = posix.join(pattern).replace(/\/(?:\*{1,2})?$/u, '')

  return /\/\*{1,2}$/u.test(pattern)
    ? workspace.startsWith(`${folder}/`)
    : workspace === folder
}

const toScope = (name: string) => {
  return `${name.split('/')[0]}/*`
}

export const readRulesOf = (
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

export const findRule = ({ name }: Dependency, rules: RulesByName) => {
  return rules.get(name) ?? rules.get(toScope(name))
}

export const matchIsAllowed = ({ name }: Dependency, rules: RulesByName) => {
  return rules.get(name) === 'allow' || rules.get(toScope(name)) === 'allow'
}

export const listWhereAllowed = (
  { name }: Dependency,
  { overrides = [] }: RuleBook
) => {
  return overrides.flatMap(({ workspaces, rules }) => {
    return rules.some(([key, rule]) => {
      return rule === 'allow' && (key === name || key === toScope(name))
    })
      ? workspaces
      : []
  })
}
