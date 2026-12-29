import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { type Dependency, listDependencies } from './dependencies.ts'
import { describeAudit, describeLater, judge } from './find-refusals.ts'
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

type CheckParams = AskedTarget & { lists: readonly string[] }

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

const check = async ({ lists, ...asked }: CheckParams) => {
  const projectDir = findProjectDir(process.cwd())
  const hasConfig = matchHasConfig(projectDir)

  if (!existsSync(join(projectDir, 'package.json'))) {
    throw new Error(`plutot found no package.json in ${projectDir}`)
  }

  resolveOwnName()
  const { dependencies } = await listDependencies(projectDir)
  const { createTargetReader } = await import('./target.ts')
  const readTarget = createTargetReader(projectDir, asked)
  const rules = await loadRules(
    projectDir,
    hasConfig || lists.length > 0 ? lists : ['recommended']
  )
  const { refusals, later } = judge(dependencies, rules, readTarget)

  console.info(`${describeTargets(dependencies, readTarget)}\n`)

  if (refusals.length === 0) {
    console.info(`✓ ${printFollowed(dependencies.length)}`)
  } else {
    console.error(describeAudit(refusals))
    process.exitCode = 1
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
        browsers: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        list: { type: 'string', multiple: true, default: [] },
        node: { type: 'string' }
      }
    })
    const [command] = positionals

    if (command === 'check' && !values.help) {
      await check({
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
