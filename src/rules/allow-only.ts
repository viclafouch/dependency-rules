import type { Dependency } from '#src/project/dependencies.ts'
import { readWorkspaceNames } from '#src/project/workspaces.ts'
import type { Rule } from './config.ts'

type RulesByName = Map<string, Rule | 'allow'>

export const EVERY_PACKAGE = '*'
const NOT_IN_LIST = {
  why: 'It is not in `allowOnly`, the packages that the plutot config lets in.'
} as const satisfies Rule
const LOCAL_SPECIFIER =
  /^(?:(?:workspace|link|portal):|file:(?!.*\.t(?:ar\.)?gz$))/u

export const findNamedRule = (
  name: string,
  rules: ReadonlyMap<string, Rule | 'allow'>
) => {
  return rules.get(name) ?? rules.get(`${name.split('/')[0]}/*`)
}

export const matchIsLocal = ({ specifier }: Dependency) => {
  return LOCAL_SPECIFIER.test(specifier)
}

const letIn = (rules: RulesByName, names: Iterable<string>) => {
  for (const name of names) {
    if (findNamedRule(name, rules) === undefined) {
      rules.set(name, 'allow')
    }
  }
}

type CloseParams = {
  approved: Iterable<string>
  needed: Iterable<string>
}

export const closeList = (
  rules: RulesByName,
  { approved, needed }: CloseParams
) => {
  for (const name of approved) {
    rules.set(name, 'allow')
  }

  letIn(rules, needed)
  rules.set(EVERY_PACKAGE, NOT_IN_LIST)
}

export const letProjectIn = async (
  rules: RulesByName,
  projectDir: string,
  readKnown: () => Promise<readonly Dependency[]>
) => {
  if (!rules.has(EVERY_PACKAGE)) {
    return
  }

  const known = await readKnown()
  letIn(rules, [
    ...(await readWorkspaceNames(projectDir)),
    ...known.map(({ name }) => {
      return name
    })
  ])
}
