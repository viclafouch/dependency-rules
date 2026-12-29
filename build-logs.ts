import { join } from 'node:path'
import recommended from './recommended.json' with { type: 'json' }
import { escapeHtml } from './site/html.ts'
import {
  colorLine,
  install,
  printResult,
  printSession,
  runCheck,
  say,
  write
} from './site/terminal.ts'
import { printVersions } from './site/versions.ts'
import type { Rule } from './src/config.ts'
import { describeAudit, describeRefusals, judge } from './src/find-refusals.ts'
import { matchHasNeeds, printNeeds } from './src/needs.ts'
import { mapLines } from './src/paint.ts'
import { printList } from './src/print-list.ts'
import { createTargetReader } from './src/target.ts'
import opinionated from './viclafouch/opinionated.json' with { type: 'json' }

const SITE = join(import.meta.dirname, 'site')
const AUDITED = [
  'moment',
  'date-fns',
  'dayjs',
  'axios',
  'request',
  'node-sass',
  'uuid',
  'react-scripts'
] as const

const PLATFORMS = [
  { year: '2022', node: '18' },
  { year: '2024', node: '22.18' },
  { year: '2025', node: '24.10' },
  { year: '2026', node: '26' }
] as const
const REPLACED_BY_PLATFORM = [
  'node-fetch',
  'uuid',
  'nodemon',
  'ts-node',
  'sass',
  'dotenv',
  'moment'
] as const

const FACTS = new Map(Object.entries<Rule>(recommended.rules))
export const EVERY_RULE = {
  ...recommended.rules,
  ...opinionated.rules
} satisfies Record<string, Rule>
const BOTH_LISTS = new Map(Object.entries<Rule>(EVERY_RULE))

const readNewest = createTargetReader(SITE, {
  node: '26',
  browsers: 'baseline 2026'
})

const refuse = (
  names: readonly string[],
  rules: ReadonlyMap<string, Rule> = FACTS
) => {
  const dependencies = names.map((name) => {
    return { alias: name, name, workspace: '.', specifier: '' }
  })
  const { refusals } = judge(dependencies, rules, readNewest)

  if (refusals.length !== names.length) {
    throw new Error(`A rule is missing for one of ${printList(names)}`)
  }

  return refusals
}

export const colorLog = (text: string) => {
  return mapLines(escapeHtml(text), colorLine)
}

export const REFUSAL = `$ npm install moment\n\n${describeRefusals(refuse(['moment']))}`
export const AUDIT = describeAudit(refuse(AUDITED, BOTH_LISTS))
const DETAIL = /^ {2}(?:Why|Source): /u

const shorten = (text: string) => {
  const lines = text.split('\n').filter(Boolean)
  const shown = lines.filter((line) => {
    return !DETAIL.test(line)
  })

  return [
    ...colorLog(shown.join('\n')).split('\n'),
    `<span class="detail">… +${lines.length - shown.length} lines: why, and the source (ctrl+o to expand)</span>`
  ]
}

const listNames = (names: readonly string[], isBuiltIn: boolean) => {
  return refuse(names, BOTH_LISTS)
    .filter(({ rule }) => {
      return (rule.builtIn ?? false) === isBuiltIn
    })
    .map(({ name }) => {
      return name
    })
}

const ADDED = ['moment', 'axios', 'styled-components'] as const
const OWN_RULES = new Map<string, Rule>([
  ...FACTS,
  ['axios', { use: 'fetch' }],
  ['styled-components', { use: 'Tailwind CSS' }]
])
const REPLACED_BY_NODE = [
  'moment',
  'dotenv',
  'uuid',
  'nodemon',
  'ts-node'
] as const

export const SESSION = printSession([
  {
    id: 'feature',
    label: 'New feature',
    prompt: 'Add a page to book a room.',
    crossedOut:
      'Use fetch, not axios. No moment for the dates. No styled-components, we have Tailwind. And check that somebody still maintains a library before you install it.',
    steps: [
      say(
        'I need three libraries: moment for the dates, axios for the requests, and styled-components for the style.'
      ),
      install(ADDED.join(' ')),
      ...printResult(shorten(describeRefusals(refuse(ADDED, OWN_RULES), ''))),
      say(
        'This project refuses all three. It uses Temporal, fetch and Tailwind CSS, so there is nothing to install.'
      ),
      ...write('src/pages/booking.tsx'),
      say('The page is ready. Libraries added: none.')
    ]
  },
  {
    id: 'audit',
    label: 'Audit',
    prompt: 'Audit the libraries of my site. Which ones are too old?',
    steps: [
      runCheck(),
      ...printResult(shorten(AUDIT)),
      say(
        `You can delete ${printList(listNames(AUDITED, true))}: JavaScript and the browsers do it now.`
      ),
      say(
        `Then ${printList(listNames(AUDITED, false))} becomes Vite. Shall I start?`
      )
    ]
  },
  {
    id: 'upgrade',
    label: 'Upgrade',
    prompt: 'What could I delete if we move to Node.js 26?',
    steps: [
      runCheck(' --node 26 --browsers "baseline 2026"'),
      ...printResult([
        `For ${escapeHtml(readNewest('.').label)}`,
        ...shorten(describeAudit(refuse(REPLACED_BY_NODE, BOTH_LISTS)))
      ]),
      say(
        `All ${REPLACED_BY_NODE.length} of them: Node.js 26 does their job. Shall I open the pull request?`
      )
    ]
  }
])

const describePlatform = ({ year, node }: (typeof PLATFORMS)[number]) => {
  const target = createTargetReader(SITE, {
    node,
    browsers: `baseline ${year}`
  })('.')
  const packages = REPLACED_BY_PLATFORM.map((name) => {
    const { use = '', builtIn, needs = {} } = BOTH_LISTS.get(name) ?? {}

    if (builtIn !== true) {
      throw new Error(`No rule says that ${name} is built in`)
    }

    return {
      name,
      native: use.split(', or ')[0] ?? use,
      missing: matchHasNeeds(target, needs) ? null : printNeeds(needs)
    }
  })

  return { year, node, packages }
}

export const VERSIONS = printVersions(PLATFORMS.map(describePlatform))
