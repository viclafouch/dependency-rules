import type { Rule } from './config.ts'
import type { Dependency } from './dependencies.ts'
import { matchHasNeeds, printNeeds, type ReadTarget } from './needs.ts'

export type Refusal = Dependency & { rule: Rule }

const matchWorkspace = (pattern: string, workspace: string) => {
  return pattern.endsWith('/*')
    ? workspace.startsWith(pattern.slice(0, -1))
    : workspace === pattern
}

const readUse = ({ use, needs = {}, otherwise = '' }: Rule) => {
  return use === undefined
    ? otherwise
    : `${otherwise}, or ${use} from ${printNeeds(needs)}`
}

export const judge = (
  dependencies: readonly Dependency[],
  rules: ReadonlyMap<string, Rule | 'off'>,
  readTarget: ReadTarget
) => {
  const refusals: Refusal[] = []
  const later: Refusal[] = []

  for (const dependency of dependencies) {
    const { name, workspace } = dependency
    const rule = rules.get(name) ?? rules.get(`${name.split('/')[0]}/*`)
    const isAllowed =
      rule === undefined ||
      rule === 'off' ||
      rule.allowIn?.some((pattern) => {
        return matchWorkspace(pattern, workspace)
      })

    if (isAllowed) {
      continue
    }

    if (
      rule.needs === undefined ||
      matchHasNeeds(readTarget(workspace), rule.needs)
    ) {
      refusals.push({ ...dependency, rule })
    } else if (rule.otherwise === undefined) {
      later.push({ ...dependency, rule })
    } else {
      refusals.push({ ...dependency, rule: { ...rule, use: readUse(rule) } })
    }
  }

  return { refusals, later }
}

const removeControlCharacters = (text: string) => {
  return text.replaceAll(/\p{Cc}+/gu, ' ')
}

const printPlaces = (group: readonly Refusal[]) => {
  const places = [
    ...new Set(
      group.map(({ workspace }) => {
        return workspace
      })
    )
  ]

  return places.length === 1 && places[0] === '.'
    ? ''
    : ` (${places.join(', ')})`
}

const groupByName = (refusals: readonly Refusal[]) => {
  return [
    ...Map.groupBy(refusals, ({ name, rule }) => {
      return `${name} ${rule.use}`
    }).values()
  ]
}

const describeGroup = (group: readonly Refusal[], ending: string) => {
  return group.slice(0, 1).map(({ name, rule }) => {
    return [
      `✗ ${name}${printPlaces(group)}${ending}`,
      ...[
        ['Use instead', rule.use] as const,
        ['Why', rule.why] as const,
        ['Source', rule.source] as const
      ].flatMap(([title, text]) => {
        return text === undefined
          ? []
          : [`  ${title}: ${removeControlCharacters(text)}`]
      })
    ].join('\n')
  })
}

const describeGroups = (refusals: readonly Refusal[], ending = '') => {
  return groupByName(refusals).flatMap((group) => {
    return describeGroup(group, ending)
  })
}

const NEXT_STEP =
  'If package.json names it, take it out by hand. If the replacement cannot do the job, stop and ask the maintainer: the rules live in the plutot config.'

export const describeRefusals = (refusals: readonly Refusal[]) => {
  return [
    ...describeGroups(refusals, ' is not used in this project.'),
    NEXT_STEP
  ].join('\n\n')
}

export const describeAudit = (refusals: readonly Refusal[]) => {
  const groups = describeGroups(refusals)

  return [...groups, `${groups.length} to replace.`].join('\n\n')
}

export const describeLater = (later: readonly Refusal[]) => {
  return groupByName(later)
    .flatMap((group) => {
      return group.slice(0, 1)
    })
    .map(({ name, rule: { use = 'nothing', needs = {} } }) => {
      return `  ${name} → ${removeControlCharacters(use)}, from ${printNeeds(needs)}`
    })
    .join('\n')
}

export const createRefusalError = (refusals: readonly Refusal[]) => {
  const error = new Error(`\n\n${describeRefusals(refusals)}\n`)
  error.stack = error.message

  return error
}
