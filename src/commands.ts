import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { describeAnnotations } from './annotate.ts'
import { type Dependency, listDependencies } from './dependencies.ts'
import { describeAudit, describeLater, judge } from './find-refusals.ts'
import { findBase, keepNew, readCommitted } from './history.ts'
import { init } from './init.ts'
import { findProjectDir, loadRules, matchHasConfig } from './load-rules.ts'
import type { ReadTarget } from './needs.ts'
import { resolveOwnName } from './own-name.ts'
import type { AskedTarget } from './target.ts'

const HELP = `plutot check             List every package that breaks a rule. It installs and changes nothing.
plutot init              Set the project up, so that an install refuses these packages

Options of check:
  --node 26               As if the project ran on this Node.js
  --browsers "last 2 years"
                          As if the project supported these browsers, in any query of browserslist
  --base origin/main      Only what is new since this branch left that one
  --list opinionated      The list to follow, instead of those of the config. It can be repeated.`

const MAX_PLACES = 5

const printPlaces = (places: readonly string[]) => {
  const others = places.length - MAX_PLACES

  return others > 0
    ? `${places.slice(0, MAX_PLACES).join(', ')} and ${others} more`
    : places.join(', ')
}

const printFollowed = (count: number) => {
  return count === 1
    ? '1 dependency follows the rules.'
    : `${count} dependencies follow the rules.`
}

type CheckParams = AskedTarget & {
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
  const commit = await findBase(projectDir, base)
  const committed = await readCommitted(projectDir, workspaces, commit)

  if (!committed.hasCommit) {
    throw new Error(
      `plutot cannot find the commit "${base}". In CI, fetch the history first, with \`fetch-depth: 0\` for actions/checkout.`
    )
  }

  return keepNew({
    dependencies,
    projectDir,
    committed: Promise.resolve(committed),
    readLocked: async () => {
      return []
    }
  })
}

const check = async ({ lists, base, ...asked }: CheckParams) => {
  const projectDir = findProjectDir(process.cwd())
  const hasConfig = matchHasConfig(projectDir)

  if (!existsSync(join(projectDir, 'package.json'))) {
    throw new Error(`plutot found no package.json in ${projectDir}`)
  }

  resolveOwnName()
  const project = await listDependencies(projectDir)
  const dependencies =
    base === undefined
      ? project.dependencies
      : await keepNewSince(base, projectDir, project)
  const { createTargetReader } = await import('./target.ts')
  const readTarget = createTargetReader(projectDir, asked)
  const rules = await loadRules(
    projectDir,
    hasConfig || lists.length > 0 ? lists : ['recommended']
  )
  const { refusals, later } = judge(dependencies, rules, readTarget)

  if (dependencies.length > 0) {
    console.info(`${describeTargets(dependencies, readTarget)}\n`)
  }

  if (refusals.length === 0) {
    console.info(
      base === undefined
        ? `✓ ${printFollowed(dependencies.length)}`
        : `✓ No new package breaks a rule since ${base}.`
    )
  } else {
    console.error(describeAudit(refusals))
    process.exitCode = 1

    if (process.env.GITHUB_ACTIONS === 'true') {
      console.info(describeAnnotations(refusals, projectDir))
    }
  }

  if (later.length > 0) {
    console.info(`\nLater, with newer versions:\n${describeLater(later)}`)
  }

  if (!hasConfig && lists.length === 0) {
    console.info(
      '\nNo config here, so this is the `recommended` list. Add `--list recommended --list opinionated` for the choices of its author too.'
    )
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
    const [command] = positionals

    if (command === 'check' && !values.help) {
      await check({
        base: values.base,
        lists: values.list,
        node: values.node,
        browsers: values.browsers
      })
    } else if (command === 'init' && !values.help) {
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
