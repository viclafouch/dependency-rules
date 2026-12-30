import recommended from '#rules/recommended.json' with { type: 'json' }
import { printNeeds } from '#src/project/needs.ts'
import type { Replacement } from '#src/rules/config.ts'
import { escapeHtml } from './html.ts'

const REASONS = {
  stopped: 'Its author moved on',
  platform: 'Built into the platform',
  tools: 'Built into your tools',
  abandoned: 'No longer maintained'
} as const

type Reason = keyof typeof REASONS

const KNOWN_REASONS = new Map<string, Reason>([
  ['@material-ui/core', 'stopped'],
  ['@material-ui/icons', 'stopped'],
  ['@material-ui/lab', 'stopped'],
  ['@typescript/native-preview', 'stopped'],
  ['apollo-server', 'stopped'],
  ['apollo-server-core', 'stopped'],
  ['apollo-server-express', 'stopped'],
  ['apollo-server-lambda', 'stopped'],
  ['aws-sdk', 'stopped'],
  ['critters', 'stopped'],
  ['enzyme', 'abandoned'],
  ['framer-motion', 'stopped'],
  ['optimize-css-assets-webpack-plugin', 'stopped'],
  ['react-helmet', 'abandoned'],
  ['vue-template-compiler', 'stopped']
])
const REASONS_IN_WORDS: readonly (readonly [RegExp, Reason])[] = [
  [
    /deprecat|archiv|renamed|moved|now called|no longer (?:supported|gets|maintain|under)|unmaintained|maintenance mode|points? to|ended|legacy|asks? (?:you|people)|advises|stopped|removed it|carries on|says not|on purpose|emptied/iu,
    'stopped'
  ],
  [/last release/iu, 'abandoned'],
  [/built in|own types|part of|since version|itself|already/iu, 'tools']
]
const FAMOUS = new Set([
  '@google/generative-ai',
  'clipboard',
  'framer-motion',
  'lodash.get',
  'moment',
  'node-fetch',
  'numeral',
  'react-beautiful-dnd',
  'react-scripts',
  'recoil',
  'tsup',
  'xlsx'
])

const FACTS = Object.entries<Replacement>(recommended.replace).toSorted(
  ([first], [second]) => {
    return first.localeCompare(second, 'en')
  }
)

export const COUNT = String(FACTS.length)

const readReason = (
  name: string,
  { builtIn, why = '' }: Replacement
): Reason => {
  if (builtIn) {
    return 'platform'
  }

  const reason =
    KNOWN_REASONS.get(name) ??
    REASONS_IN_WORDS.find(([words]) => {
      return words.test(why)
    })?.[1]

  if (reason === undefined) {
    throw new Error(
      `Nothing in the "why" of ${name} makes it a fact: say it there, or leave the package out`
    )
  }

  return reason
}

const describeStart = ({ needs, otherwise }: Replacement) => {
  if (needs === undefined) {
    return ''
  }

  const before =
    otherwise === undefined ? 'the package is allowed' : `use ${otherwise}`

  return `Starts with ${printNeeds(needs)}. Before that, ${before}.`
}

const printRow = ([name, fact]: readonly [string, Replacement]) => {
  const { with: use, why = '', source = '' } = fact
  const start = describeStart(fact)

  return `<li id="${escapeHtml(name)}" data-name="${escapeHtml(name.toLowerCase())}"${FAMOUS.has(name) ? ' data-famous' : ''}>
<h2><a href="#${encodeURIComponent(name)}">${escapeHtml(name)}</a></h2>
<div>
<p class="use">Use instead: <strong>${escapeHtml(use)}</strong></p>
<p>${escapeHtml(why)} <a href="${escapeHtml(source)}">Source</a></p>
<p class="more">${escapeHtml(`${REASONS[readReason(name, fact)]}. ${start}`.trim())}</p></div></li>`
}

const countReasons = () => {
  const reasons = FACTS.map(([name, fact]) => {
    return readReason(name, fact)
  })

  return Object.entries(REASONS)
    .map(([key, label]) => {
      const count = reasons.filter((reason) => {
        return reason === key
      }).length

      return { count, label }
    })
    .toSorted((first, second) => {
      return second.count - first.count
    })
}

const printInMarkdown = ([name, fact]: readonly [string, Replacement]) => {
  const details = [fact.why, describeStart(fact)].filter(Boolean).join(' ')

  return `- Instead of \`${name}\`: ${fact.with}. ${REASONS[readReason(name, fact)]}. ${details} [Source](${fact.source})`
}

export const PACKAGES = {
  parts: {
    count: COUNT,
    reasons: countReasons()
      .map(({ count, label }) => {
        return `<li><b>${count}</b> ${label.toLowerCase()}</li>`
      })
      .join(''),
    rules: FACTS.map(printRow).join('\n')
  },
  markdown: `# Find a replacement

plutot knows ${COUNT} packages. These are facts, on by default.

${FACTS.map(printInMarkdown).join('\n')}
`
}
