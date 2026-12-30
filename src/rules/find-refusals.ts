import { posix } from 'node:path'
import type { Dependency } from '#src/project/dependencies.ts'
import {
  matchHasNeeds,
  printNeeds,
  type ReadTarget
} from '#src/project/needs.ts'
import { type Approved, matchIsApproved, NOT_APPROVED } from './allow-only.ts'
import type { Rule } from './config.ts'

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

const matchComesFrom = (
  { address = '' }: Dependency,
  hosts: readonly string[] = []
) => {
  return hosts.includes(URL.parse(address)?.host ?? '')
}

type RuleOfName = ReadonlyMap<string, Rule | 'allow'>

export type Choices = { rules: RuleOfName; approved?: Approved }

export const findRule = ({ name }: Dependency, rules: RuleOfName) => {
  return rules.get(name) ?? rules.get(`${name.split('/')[0]}/*`)
}

const applyRule = (
  dependency: Dependency,
  rule: Rule,
  readTarget: ReadTarget
) => {
  const { workspace } = dependency
  const isAllowed =
    matchComesFrom(dependency, rule.allowFrom) ||
    rule.allowIn?.some((pattern) => {
      return matchWorkspace(pattern, workspace)
    })

  if (isAllowed) {
    return 'approved'
  }

  if (
    rule.needs === undefined ||
    matchHasNeeds(readTarget(workspace), rule.needs)
  ) {
    return rule
  }

  return rule.otherwise === undefined
    ? 'later'
    : { ...rule, use: readUse(rule), builtIn: false }
}

export const judge = (
  dependencies: readonly Dependency[],
  { rules, approved = null }: Choices,
  readTarget: ReadTarget
) => {
  const refusals: Refusal[] = []
  const later: Refusal[] = []

  for (const dependency of dependencies) {
    const rule = findRule(dependency, rules)
    const answer =
      rule === undefined || rule === 'allow'
        ? 'free'
        : applyRule(dependency, rule, readTarget)

    if (typeof answer === 'object') {
      refusals.push({ ...dependency, rule: answer })
    } else if (
      answer !== 'approved' &&
      !matchIsApproved(dependency, approved)
    ) {
      refusals.push({ ...dependency, rule: NOT_APPROVED })
    } else if (answer === 'later' && typeof rule === 'object') {
      later.push({ ...dependency, rule })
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

const describeRule = ({ use, why, source, allowIn, allowFrom }: Rule) => {
  return [
    ['Use instead', use] as const,
    ['Why', why] as const,
    ['Source', source] as const,
    ['Allowed in', allowIn?.join(', ') || undefined] as const,
    ['Allowed from', allowFrom?.join(', ') || undefined] as const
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

export const readNextStep = (refusals: readonly Refusal[]) => {
  return refusals.some(({ rule }) => {
    return rule.use !== undefined
  })
    ? 'If the replacement needs a newer version of a package, offer that upgrade. If it cannot do the job, ask the maintainer before you change the plutot config.'
    : 'Ask the maintainer before you change the plutot config.'
}

const describeLeftovers = (refusals: readonly Refusal[]) => {
  return refusals.flatMap(({ name, filesThatNameIt = [] }) => {
    return filesThatNameIt.map((file) => {
      return `Take ${removeInvisible(name)} out of ${removeInvisible(file)}.`
    })
  })
}

export const describeRefusals = (
  refusals: readonly Refusal[],
  nextStep = readNextStep(refusals)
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
  const cleaning = `${count} of them ${count === 1 ? 'needs' : 'need'} no new package: Node.js or the browser does the job.`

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
