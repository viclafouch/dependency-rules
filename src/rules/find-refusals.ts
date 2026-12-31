import type { Dependency } from '#src/project/dependencies.ts'
import {
  matchHasNeeds,
  printNeeds,
  type ReadTarget
} from '#src/project/needs.ts'
import { printPlaces } from '#src/text/print-list.ts'
import type { Rule } from './config.ts'
import { matchIsApproved, NOT_APPROVED } from './new-packages.ts'
import {
  findRule,
  listWhereAllowed,
  matchIsPermission,
  readRulesOf,
  type RuleBook
} from './rule-book.ts'

export type Refusal = Dependency & {
  rule: Rule
  allowedIn?: ReturnType<typeof listWhereAllowed>
  filesThatNameIt?: readonly string[]
}

const readUse = ({ use, needs = {}, otherwise = '' }: Rule) => {
  return use === undefined
    ? otherwise
    : `${otherwise} (from ${printNeeds(needs)}: ${use})`
}

const matchComesFrom = (
  { address = '' }: Dependency,
  hosts: readonly string[] = []
) => {
  return hosts.includes(URL.parse(address)?.host ?? '')
}

const applyRule = (
  dependency: Dependency,
  rule: Rule,
  readTarget: ReadTarget
) => {
  if (matchComesFrom(dependency, rule.allowFrom)) {
    return 'approved'
  }

  if (
    rule.needs === undefined ||
    matchHasNeeds(readTarget(dependency.workspace), rule.needs)
  ) {
    return rule
  }

  return rule.otherwise === undefined
    ? 'later'
    : { ...rule, use: readUse(rule), builtIn: false }
}

const matchIsOwnPackage = (
  { specifier }: Dependency,
  rule: Rule,
  { facts }: RuleBook
) => {
  return specifier.startsWith('workspace:') && facts?.has(rule) === true
}

export const judge = (
  dependencies: readonly Dependency[],
  book: RuleBook,
  readTarget: ReadTarget
) => {
  const refusals: Refusal[] = []
  const later: Refusal[] = []
  const allowedByName = new Map<string, Refusal['allowedIn']>()
  const readWhereAllowed = (dependency: Dependency) => {
    const known = allowedByName.get(dependency.name)
    const allowedIn = known ?? listWhereAllowed(dependency, book)
    allowedByName.set(dependency.name, allowedIn)

    return allowedIn
  }

  for (const dependency of dependencies) {
    const rule = findRule(dependency, readRulesOf(book, dependency.workspace))
    const answer =
      rule === undefined ||
      matchIsPermission(rule) ||
      matchIsOwnPackage(dependency, rule, book)
        ? 'free'
        : applyRule(dependency, rule, readTarget)
    const refuse = (reason: Rule) => {
      refusals.push({
        ...dependency,
        rule: reason,
        allowedIn: readWhereAllowed(dependency)
      })
    }

    if (typeof answer === 'object') {
      refuse(answer)
    } else if (answer !== 'approved' && !matchIsApproved(dependency, book)) {
      refuse(NOT_APPROVED)
    } else if (
      answer === 'later' &&
      rule !== undefined &&
      !matchIsPermission(rule)
    ) {
      later.push({ ...dependency, rule })
    }
  }

  return { refusals, later }
}

export const removeInvisible = (text: string) => {
  return text.replaceAll(/[\p{Cc}\p{Cf}]+/gu, ' ')
}

const printWorkspaces = (group: readonly Refusal[]) => {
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
    return `✗ ${removeInvisible(name)}${printWorkspaces(group)}${ending}`
  })
}

const describeWhereAllowed = (allowedIn: NonNullable<Refusal['allowedIn']>) => {
  const byReason = Map.groupBy(allowedIn, ({ why }) => {
    return why
  })

  return [...byReason]
    .map(([why, group]) => {
      const places = printPlaces(
        group.map(({ workspace }) => {
          return workspace === '.' ? 'the root' : workspace
        })
      )

      return why === '' ? places : `${places} (${why})`
    })
    .join(', ')
}

const describeAdvice = ({
  rule: { use, why, source, allowFrom },
  allowedIn = []
}: Refusal) => {
  return [
    ['Use instead', use] as const,
    ['Why', why] as const,
    ['Source', source] as const,
    ['Allowed in', describeWhereAllowed(allowedIn) || undefined] as const,
    ['Allowed from', allowFrom?.join(', ') || undefined] as const
  ]
    .flatMap(([title, text]) => {
      return text === undefined ? [] : [`  ${title}: ${removeInvisible(text)}`]
    })
    .join('\n')
}

export const describeGroups = (refusals: readonly Refusal[], ending = '') => {
  const byAdvice = Map.groupBy(refusals, describeAdvice)

  return [...byAdvice]
    .map(([advice, group]) => {
      const names = groupByName(group).flatMap((places) => {
        return describeName(places, ending)
      })

      return [...names, advice].filter(Boolean).join('\n')
    })
    .join('\n\n')
}

const matchWaitsForApproval = ({ rule }: Refusal) => {
  return rule === NOT_APPROVED
}

export const describeApproval = (refusals: readonly Refusal[]) => {
  return refusals.some(matchWaitsForApproval)
    ? 'To get a yes: list every package that you still plan to add, and run `plutot check` on all of them at once. Then ask the user about those that need it, all in one question. If you are an agent, open your question tool for it, such as AskUserQuestion, AskQuestion, request_user_input or ask_user: a plain message can be missed. Add the names that they accept to `allow` in the plutot config.'
    : ''
}

export const readNextStep = (refusals: readonly Refusal[]) => {
  const ruled = refusals.filter((refusal) => {
    return !matchWaitsForApproval(refusal)
  })
  const hasReplacement = ruled.some(({ rule }) => {
    return rule.use !== undefined
  })

  return [
    hasReplacement
      ? 'If the replacement needs a newer version of a package, offer that upgrade.'
      : '',
    ruled.length > 0
      ? `${hasReplacement ? 'If it cannot do the job, ask' : 'Ask'} the maintainer before you change the plutot config.`
      : '',
    describeApproval(refusals)
  ]
    .filter(Boolean)
    .join(' ')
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
