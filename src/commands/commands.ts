import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { resolveOwnName } from '#src/managers/own-name.ts'
import { type Dependency, listDependencies } from '#src/project/dependencies.ts'
import { findProjectDir, matchHasConfig } from '#src/project/find-folders.ts'
import { keepNew, readBase, readCommitted } from '#src/project/history.ts'
import type { ReadTarget } from '#src/project/needs.ts'
import { readAddress, readAskedName } from '#src/project/specifier.ts'
import type { AskedTarget } from '#src/project/target.ts'
import { listNestedSince } from '#src/project/untracked.ts'
import {
  describeApproval,
  describeAudit,
  describeGroups,
  describeLater,
  judge,
  type Refusal,
  removeInvisible
} from '#src/rules/find-refusals.ts'
import { loadRules } from '#src/rules/load-rules.ts'
import { addKnownPackages } from '#src/rules/new-packages.ts'
import {
  findRule,
  matchIsPermission,
  matchWorkspace,
  readRulesOf,
  type RuleBook
} from '#src/rules/rule-book.ts'
import { paint } from '#src/text/paint.ts'
import { printList, printPlaces } from '#src/text/print-list.ts'
import { describeAnnotations } from './annotate.ts'
import { init, readInitCommand } from './init.ts'

const HELP = `plutot check             List every package that breaks a rule. It installs and changes nothing.
plutot check moment      Say whether a rule refuses this package, before you add it. It takes several names.
plutot init              Set the project up, so that an install refuses these packages

Options of check:
  --node 26               As if the project ran on this Node.js
  --browsers "last 2 years"
                          As if the project supported these browsers, such as "chrome 120" or "baseline 2024"
  --base origin/main      Only what is new since this branch was created from that one
  --list @acme/plutot-config
                          The shared list to follow, instead of those of the config. It can be repeated.

check exits with 1 when a package breaks a rule.
The guide: https://viclafouch.github.io/plutot/llms.txt`

const printFollowed = (count: number) => {
  return count === 1
    ? '1 dependency follows the rules.'
    : `${count} dependencies follow the rules.`
}

type CheckParams = AskedTarget & {
  names: readonly string[]
  lists: readonly string[]
  base: string | undefined
}

const describeTargets = (
  dependencies: readonly Dependency[],
  readTarget: ReadTarget
) => {
  const workspaces = [
    ...new Set(
      dependencies.map(({ workspace }) => {
        return workspace
      })
    )
  ]
  const byLabel = Map.groupBy(workspaces, (workspace) => {
    return readTarget(workspace).label
  })

  return [...byLabel]
    .map(([label, places]) => {
      return byLabel.size === 1
        ? `For ${label}`
        : `For ${label}: ${printPlaces(places)}`
    })
    .join('\n')
}

const keepNewSince = async (
  base: string,
  projectDir: string,
  { dependencies, workspaces }: Awaited<ReturnType<typeof listDependencies>>
) => {
  const committed = await readBase(projectDir, workspaces, base)

  if (committed === null) {
    throw new Error(
      `plutot cannot find where this branch started from "${base}". In CI, fetch the whole history first, with \`fetch-depth: 0\` for actions/checkout.`
    )
  }

  const added = await listNestedSince(projectDir, committed.commit, workspaces)

  return keepNew({
    dependencies,
    projectDir,
    committed: Promise.resolve(committed),
    readLocked: async () => {
      return dependencies.filter(({ workspace }) => {
        return !added.has(workspace)
      })
    }
  })
}

const toDependencies = (names: readonly string[]): Dependency[] => {
  const found = names.map((asked) => {
    const name = readAskedName(asked)

    if (name === undefined) {
      throw new Error(`"${asked}" is not a package name`)
    }

    return {
      alias: name,
      name,
      workspace: '.',
      specifier: '',
      ...readAddress([asked])
    }
  })

  return [
    ...new Map(
      found.map((dependency) => {
        return [`${dependency.name} ${dependency.address}`, dependency]
      })
    ).values()
  ]
}

const readChecked = async (
  projectDir: string,
  { names, base }: Pick<CheckParams, 'names' | 'base'>
) => {
  if (names.length > 0) {
    return toDependencies(names)
  }

  const project = await listDependencies(projectDir)

  return base === undefined
    ? project.dependencies
    : keepNewSince(base, projectDir, project)
}

const spreadOverWorkspaces = (
  dependencies: readonly Dependency[],
  workspaces: readonly string[] = []
) => {
  return workspaces.flatMap((workspace) => {
    return dependencies.map((dependency) => {
      return { ...dependency, workspace }
    })
  })
}

const readRuleBook = async (
  projectDir: string,
  dependencies: readonly Dependency[],
  { names, base, lists }: Pick<CheckParams, 'names' | 'base' | 'lists'>
): Promise<RuleBook> => {
  const book = await loadRules(projectDir, { lists })

  if (names.length === 0 && base === undefined) {
    return { ...book, known: null }
  }

  const project = await listDependencies(projectDir)
  const bookOfNames = { ...book, workspaces: project.workspaces }

  return addKnownPackages(names.length > 0 ? bookOfNames : book, {
    dependencies:
      names.length > 0
        ? spreadOverWorkspaces(dependencies, project.workspaces)
        : dependencies,
    projectDir,
    committed:
      base === undefined
        ? readCommitted(projectDir, project.workspaces)
        : readBase(projectDir, project.workspaces, base),
    readUncommitted: async () => {
      return base === undefined ? project.dependencies : []
    }
  })
}

const describeReasons = (
  dependencies: readonly Dependency[],
  book: RuleBook
) => {
  return dependencies.flatMap((dependency) => {
    const rule = findRule(dependency, readRulesOf(book, dependency.workspace))

    return matchIsPermission(rule) && rule.why !== undefined
      ? [`  ${dependency.name}: ${removeInvisible(rule.why)}`]
      : []
  })
}

const describeFree = (
  dependencies: readonly Dependency[],
  book: RuleBook,
  place = ''
) => {
  const names = dependencies.map(({ name }) => {
    return name
  })

  return [
    `✓ No rule refuses ${printList(names)}${place}.`,
    ...describeReasons(dependencies, book)
  ].join('\n')
}

const describePass = (
  dependencies: readonly Dependency[],
  {
    names,
    base,
    book
  }: Pick<CheckParams, 'names' | 'base'> & { book: RuleBook }
) => {
  if (names.length > 0) {
    return describeFree(dependencies, book)
  }

  return base === undefined
    ? `✓ ${printFollowed(dependencies.length)}`
    : `✓ No new package breaks a rule since ${base}.`
}

const reportAskedNames = (
  free: readonly Dependency[],
  refusals: readonly Refusal[],
  book: RuleBook
) => {
  const refusedSomewhere = new Set(
    refusals.map(({ name }) => {
      return name
    })
  )
  const { true: partly = [], false: everywhere = [] } = Object.groupBy(
    free,
    ({ name }) => {
      return refusedSomewhere.has(name) ? 'true' : 'false'
    }
  )
  console.info(paint(describeGroups(refusals)))
  process.exitCode = 1

  if (partly.length > 0) {
    console.info(
      paint(`\n${describeFree(partly, book, ' in the other workspaces')}`)
    )
  }

  if (everywhere.length > 0) {
    console.info(paint(`\n${describeFree(everywhere, book)}`))
  }

  const approval = describeApproval(refusals)

  if (approval !== '') {
    console.info(`\n${approval}`)
  }
}

const warnAboutLostOverrides = ({ overrides = [], workspaces }: RuleBook) => {
  const lost = overrides
    .flatMap((override) => {
      return override.workspaces
    })
    .filter((pattern) => {
      return !workspaces?.some((workspace) => {
        return matchWorkspace(pattern, workspace)
      })
    })

  if (lost.length > 0) {
    console.warn(
      `! No workspace matches ${printList(lost)}, in the overrides of the config.\n`
    )
  }
}

const reportProject = (refusals: readonly Refusal[], projectDir: string) => {
  console.info(paint(describeAudit(refusals)))
  process.exitCode = 1

  if (process.env.GITHUB_ACTIONS === 'true') {
    console.info(describeAnnotations(refusals, projectDir))
  }
}

const check = async ({ names, lists, base, ...asked }: CheckParams) => {
  const projectDir = findProjectDir(process.cwd())
  const hasConfig = matchHasConfig(projectDir)

  if (!existsSync(join(projectDir, 'package.json'))) {
    throw new Error(`plutot found no package.json in ${projectDir}`)
  }

  if (names.length > 0 && base !== undefined) {
    throw new Error(
      'plutot takes the names of packages or --base, and not both at once'
    )
  }

  resolveOwnName()
  const dependencies = await readChecked(projectDir, { names, base })
  const { createTargetReader } = await import('#src/project/target.ts')
  const readTarget = createTargetReader(projectDir, asked)
  const book = await readRuleBook(projectDir, dependencies, {
    names,
    base,
    lists
  })
  warnAboutLostOverrides(book)
  const { refusals, later } = judge(dependencies, book, readTarget)
  const free = dependencies.filter(({ name }) => {
    return !refusals.some((refusal) => {
      return refusal.name === name
    })
  })
  const elsewhere =
    names.length > 0
      ? judge(spreadOverWorkspaces(free, book.workspaces), book, readTarget)
          .refusals
      : []

  if (dependencies.length > 0) {
    console.info(`${describeTargets(dependencies, readTarget)}\n`)
  }

  if (refusals.length === 0 && elsewhere.length === 0) {
    console.info(paint(describePass(dependencies, { names, base, book })))
  } else if (names.length > 0) {
    reportAskedNames(free, [...refusals, ...elsewhere], book)
  } else {
    reportProject(refusals, projectDir)
  }

  if (later.length > 0) {
    console.info(
      `\nAllowed until the project has what the replacement needs:\n${describeLater(later)}`
    )
  }

  if (!hasConfig && lists.length === 0) {
    const command = readInitCommand(projectDir)
    const nextStep =
      command === null ? '' : `\nTo have each install follow it: ${command}`
    console.info(`\nNo config here, so these are the default rules.${nextStep}`)
  }
}

export const runCommand = async () => {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: {
        base: { type: 'string' },
        browsers: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        list: { type: 'string', multiple: true, default: [] },
        node: { type: 'string' }
      }
    })
    const [command, ...names] = positionals

    if (command === 'check' && !values.help) {
      await check({
        names,
        base: values.base,
        lists: values.list,
        node: values.node,
        browsers: values.browsers
      })
    } else if (command === 'init' && names.length === 0 && !values.help) {
      init(process.cwd())
    } else {
      console.info(HELP)
      process.exitCode = command === undefined || values.help ? 0 : 1
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
