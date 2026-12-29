import { join } from 'node:path'
import recommended from './recommended.json' with { type: 'json' }
import { escapeHtml } from './site/html.ts'
import { colorLine, printSession } from './site/terminal.ts'
import { printVersions } from './site/versions.ts'
import type { Rule } from './src/config.ts'
import { describeAudit, describeRefusals, judge } from './src/find-refusals.ts'
import { matchHasNeeds, printNeeds } from './src/needs.ts'
import { mapLines } from './src/paint.ts'
import { createTargetReader } from './src/target.ts'

const SITE = join(import.meta.dirname, 'site')
const AUDITED = [
  'moment',
  'request',
  'left-pad',
  'react-scripts',
  'node-sass'
] as const

const PLATFORMS = [
  { year: '2022', node: '18' },
  { year: '2024', node: '22.18' },
  { year: '2025', node: '24.3' },
  { year: '2026', node: '26' }
] as const
const REPLACED_BY_PLATFORM = [
  'node-fetch',
  'rimraf',
  'dialog-polyfill',
  'ts-node',
  '@oddbird/popover-polyfill',
  'urlpattern-polyfill',
  'temporal-polyfill'
] as const

const FACTS = new Map(Object.entries<Rule>(recommended.rules))

const refuse = (names: readonly string[]) => {
  const dependencies = names.map((name) => {
    return { alias: name, name, workspace: '.', specifier: '' }
  })
  const readNewest = createTargetReader(SITE, {
    node: '26',
    browsers: 'baseline 2026'
  })

  return judge(dependencies, FACTS, readNewest).refusals
}

export const colorLog = (text: string) => {
  return mapLines(escapeHtml(text), colorLine)
}

export const REFUSAL = `$ npm install request\n\n${describeRefusals(refuse(['request']))}`
export const AUDIT = describeAudit(refuse(AUDITED))
export const SESSION = printSession(
  colorLog(describeRefusals(refuse(['moment']), ''))
)

const describePlatform = ({ year, node }: (typeof PLATFORMS)[number]) => {
  const target = createTargetReader(SITE, {
    node,
    browsers: `baseline ${year}`
  })('.')
  const packages = REPLACED_BY_PLATFORM.map((name) => {
    const { use = '', builtIn, needs = {} } = FACTS.get(name) ?? {}

    if (builtIn !== true) {
      throw new Error(`No rule says that ${name} is built in`)
    }

    return {
      name,
      native: name === 'rimraf' ? 'fs.rm()' : use,
      missing: matchHasNeeds(target, needs) ? null : printNeeds(needs)
    }
  })

  return { year, node, packages }
}

export const VERSIONS = printVersions(PLATFORMS.map(describePlatform))
