import { posix } from 'node:path'
import type { Rule } from './config.ts'
import type { Dependency } from './dependencies.ts'
import { matchHasNeeds, printNeeds, type ReadTarget } from './needs.ts'

export type Refusal = Dependency & {
  rule: Rule
  filesThatNameIt?: readonly string[]
}

const matchWorkspace = (pattern: string, workspace: string) => {
  const folder = posix.join(pattern).replace(/\/(?:\*{1,2})?$/u, '')

  return /\/\*{1,2}$/u.test(pattern)
    ? workspace.startsWith(`${folder}/`)
    : workspace === folder
}

const readUse = ({ use, needs = {}, otherwise = '' }: Rule) => {
  return use === undefined
    ? otherwise
    : `${otherwise}, as ${use} needs ${printNeeds(needs)}`
}

const matchComesFromAdvisedAddress = (
  { address = '' }: Dependency,
  { use = '' }: Rule
) => {
  const { host = '', pathname = '' } = URL.parse(address) ?? {}

  return use.split(/[\s,]+/u).some((word) => {
    return (
      word.includes('.') &&
      ['/', '.git'].some((end) => {
        return `${host}${pathname}/`.startsWith(`${word}${end}`)
      })
    )
  })
}

type RuleOfName = ReadonlyMap<string, Rule | 'off'>

export const findRule = ({ name }: Dependency, rules: RuleOfName) => {
  return rules.get(name) ?? rules.get(`${name.split('/')[0]}/*`)
}

export const judge = (
  dependencies: readonly Dependency[],
  rules: RuleOfName,
  readTarget: ReadTarget
) => {
  const refusals: Refusal[] = []
  const later: Refusal[] = []

  for (const dependency of dependencies) {
    const { workspace } = dependency
    const rule = findRule(dependency, rules)
    const isAllowed =
      rule === undefined ||
      rule === 'off' ||
      matchComesFromAdvisedAddress(dependency, rule) ||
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
      refusals.push({
        ...dependency,
        rule: { ...rule, use: readUse(rule), builtIn: false }
      })
    }
  }

  return { refusals, later }
}

const removeInvisible = (text: string) => {
  return text.replaceAll(/[\p{Cc}\p{Cf}]+/gu, ' ')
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
    : ` (${removeInvisible(places.join(', '))})`
}

const groupByName = (refusals: readonly Refusal[]) => {
  return [
    ...Map.groupBy(refusals, ({ name, rule }) => {
      return `${name} ${rule.use}`
    }).values()
  ]
}

const describeName = (group: readonly Refusal[], ending: string) => {
  return group.slice(0, 1).map(({ name }) => {
    return `✗ ${removeInvisible(name)}${printPlaces(group)}${ending}`
  })
}

const describeRule = ({ use, why, source, allowIn }: Rule) => {
  return [
    ['Use instead', use] as const,
    ['Why', why] as const,
    ['Source', source] as const,
    ['Allowed in', allowIn?.join(', ') || undefined] as const
  ]
    .flatMap(([title, text]) => {
      return text === undefined ? [] : [`  ${title}: ${removeInvisible(text)}`]
    })
    .join('\n')
}

export const describeGroups = (refusals: readonly Refusal[], ending = '') => {
  const byAdvice = Map.groupBy(refusals, ({ rule }) => {
    return describeRule(rule)
  })

  return [...byAdvice]
    .map(([advice, group]) => {
      const names = groupByName(group).flatMap((places) => {
        return describeName(places, ending)
      })

      return [...names, advice].filter(Boolean).join('\n')
    })
    .join('\n\n')
}

const NEXT_STEP =
  'If the replacement cannot do the job, ask the maintainer before you change the plutot config.'

const describeLeftovers = (refusals: readonly Refusal[]) => {
  return refusals.flatMap(({ name, filesThatNameIt = [] }) => {
    return filesThatNameIt.map((file) => {
      return `Take ${removeInvisible(name)} out of ${removeInvisible(file)}.`
    })
  })
}

export const describeRefusals = (
  refusals: readonly Refusal[],
  nextStep = NEXT_STEP
) => {
  return [
    describeGroups(refusals, ' is not used in this project.'),
    [...new Set(describeLeftovers(refusals)), nextStep].join('\n').trim()
  ]
    .join('\n\n')
    .trim()
}

export const describeAudit = (refusals: readonly Refusal[]) => {
  const byName = [
    ...Map.groupBy(refusals, ({ name }) => {
      return name
    }).values()
  ]
  const count = byName.filter((group) => {
    return group.every(({ rule }) => {
      return rule.builtIn
    })
  }).length
  const total = `${byName.length} to replace.`
  const cleaning = `${count} of them can go with nothing to install: what your project runs on does the job.`

  return [
    describeGroups(refusals),
    count === 0 ? total : `${total} ${cleaning}`
  ].join('\n\n')
}

export const describeLater = (later: readonly Refusal[]) => {
  return groupByName(later)
    .flatMap((group) => {
      return group.slice(0, 1)
    })
    .map(({ name, rule: { use = 'nothing', needs = {} } }) => {
      return `  ${removeInvisible(name)} → ${removeInvisible(use)}, from ${printNeeds(needs)}`
    })
    .join('\n')
}

export const createRefusalError = (refusals: readonly Refusal[]) => {
  return new Error(`\n\n${describeRefusals(refusals)}\n`)
}
