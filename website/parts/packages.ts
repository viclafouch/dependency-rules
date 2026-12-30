import recommended from '#rules/recommended.json' with { type: 'json' }
import opinionated from '#rules/viclafouch/opinionated.json' with { type: 'json' }
import { printNeeds } from '#src/project/needs.ts'
import type { Rule } from '#src/rules/config.ts'
import { escapeHtml } from './html.ts'

type List = 'recommended' | 'opinion'

const LABELS = { recommended: 'Recommended', opinion: 'Opinion' } as const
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
  '@testing-library/react',
  'axios',
  'clipboard',
  'date-fns',
  'dotenv',
  'eslint',
  'framer-motion',
  'jsdom',
  'jsonwebtoken',
  'lodash',
  'lodash.get',
  'moment',
  'node-fetch',
  'numeral',
  'prettier',
  'react-beautiful-dnd',
  'react-scripts',
  'recoil',
  'swiper',
  'tsup',
  'tsx',
  'uuid',
  'xlsx'
])

const FACTS = new Map(Object.entries<Rule>(recommended.rules))
const OPINIONS = new Map(Object.entries<Rule>(opinionated.rules))
const NAMES = [...new Set([...FACTS.keys(), ...OPINIONS.keys()])].toSorted(
  (first, second) => {
    return first.localeCompare(second, 'en')
  }
)

export const COUNT = String(NAMES.length)

const readReason = (name: string, { builtIn, why = '' }: Rule): Reason => {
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
      `Nothing in the "why" of ${name} makes it a fact: say it there, or move the rule to the opinions`
    )
  }

  return reason
}

const describeStart = ({ needs, otherwise }: Rule) => {
  if (needs === undefined) {
    return ''
  }

  const before =
    otherwise === undefined ? 'the package is allowed' : `use ${otherwise}`

  return `Starts with ${printNeeds(needs)}. Before that, ${before}.`
}

const describeKind = (list: List, name: string, rule: Rule) => {
  if (list === 'recommended') {
    return REASONS[readReason(name, rule)]
  }

  if (FACTS.has(name)) {
    return 'Replaces the fact once you turn it on'
  }

  return rule.builtIn ? 'Native first' : 'A preference'
}

const printAdvice = (list: List, name: string, rule: Rule) => {
  const { use = '', why = '', source = '' } = rule
  const start = describeStart(rule)
  const id = list === 'opinion' && FACTS.has(name) ? `${name}--opinion` : ''

  return `<div class="advice" data-list="${list}"${id === '' ? '' : ` id="${escapeHtml(id)}"`}>
<p class="tags"><span class="badge">${LABELS[list]}</span><span class="tag">${describeKind(list, name, rule)}</span></p>
<p class="use">Use instead: <strong>${escapeHtml(use)}</strong></p>
<p>${escapeHtml(why)} <a href="${escapeHtml(source)}">Source</a></p>
${start === '' ? '' : `<p class="more">${escapeHtml(start)}</p>`}</div>`
}

const listAdvice = (name: string) => {
  const fact = FACTS.get(name)
  const opinion = OPINIONS.get(name)

  return [
    ...(fact === undefined
      ? []
      : [{ list: 'recommended', rule: fact } as const]),
    ...(opinion === undefined
      ? []
      : [{ list: 'opinion', rule: opinion } as const])
  ]
}

const printRow = (name: string) => {
  const advice = listAdvice(name)
  const lists = advice.map(({ list }) => {
    return list
  })

  return `<li id="${escapeHtml(name)}" data-name="${escapeHtml(name.toLowerCase())}" data-lists="${lists.join(' ')}"${FAMOUS.has(name) ? ' data-famous' : ''}>
<h2><a href="#${encodeURIComponent(name)}">${escapeHtml(name)}</a></h2>
<div>${advice
    .map(({ list, rule }) => {
      return printAdvice(list, name, rule)
    })
    .join('')}</div></li>`
}

const countReasons = () => {
  const reasons = [...FACTS].map(([name, rule]) => {
    return readReason(name, rule)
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

const printInMarkdown = (rules: ReadonlyMap<string, Rule>, list: List) => {
  return [...rules]
    .map(([name, rule]) => {
      const { use, why, source } = rule
      const details = [why, describeStart(rule)].filter(Boolean).join(' ')

      return `- Instead of \`${name}\`: ${use}. ${describeKind(list, name, rule)}. ${details} [Source](${source})`
    })
    .join('\n')
}

export const PACKAGES = {
  parts: {
    count: COUNT,
    facts: String(FACTS.size),
    opinions: String(OPINIONS.size),
    reasons: countReasons()
      .map(({ count, label }) => {
        return `<li><b>${count}</b> ${label.toLowerCase()}</li>`
      })
      .join(''),
    rules: NAMES.map(printRow).join('\n')
  },
  markdown: `# Find a replacement

plutot knows ${COUNT} packages, in two lists.

## Recommended: facts, on by default

${printInMarkdown(FACTS, 'recommended')}

## Opinions: the choices of viclafouch, off by default

These packages work. The author of plutot picks another one: what is native first, then TanStack, then tools written in Rust. Add \`viclafouch/opinionated\` to \`extends\` to follow them.

${printInMarkdown(OPINIONS, 'opinion')}
`
}
