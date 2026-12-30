import { join } from 'node:path'
import recommended from '#rules/recommended.json' with { type: 'json' }
import { matchHasNeeds, printNeeds, type Target } from '#src/project/needs.ts'
import { createTargetReader } from '#src/project/target.ts'
import type { Replacement } from '#src/rules/config.ts'
import {
  describeAudit,
  describeRefusals,
  judge
} from '#src/rules/find-refusals.ts'
import { parseList } from '#src/rules/parse-config.ts'
import { addRules, type RulesByName } from '#src/rules/rule-book.ts'
import { mapLines } from '#src/text/paint.ts'
import { printList } from '#src/text/print-list.ts'
import { escapeHtml } from './html.ts'
import {
  colorLine,
  printResult,
  printSession,
  run,
  say,
  write
} from './terminal.ts'
import { printVersions } from './versions.ts'

const WEBSITE = join(import.meta.dirname, '..')
const AUDITED = [
  'moment',
  'numeral',
  'node-fetch',
  'lodash.clonedeep',
  'ts-node',
  'react-textarea-autosize',
  'react-beautiful-dnd',
  'tsup'
] as const

const PLATFORMS = [
  { year: '2022', node: '18' },
  { year: '2024', node: '22.18' },
  { year: '2025', node: '24.10' },
  { year: '2026', node: '26' }
] as const
const REPLACED_BY_PLATFORM = [
  'numeral',
  'lodash.clonedeep',
  'uuidv4',
  'lodash.groupby',
  'ts-node',
  'escape-string-regexp',
  'react-textarea-autosize',
  'moment'
] as const

const FACTS: RulesByName = new Map(
  parseList(JSON.stringify(recommended), 'recommended')
)

const readNewest = createTargetReader(WEBSITE, {
  node: '26',
  browsers: 'baseline 2026'
})

const refuse = (names: readonly string[], rules: RulesByName = FACTS) => {
  const dependencies = names.map((name) => {
    return { alias: name, name, workspace: '.', specifier: '' }
  })
  const { refusals } = judge(dependencies, { rules }, readNewest)

  if (refusals.length !== names.length) {
    throw new Error(`A rule is missing for one of ${printList(names)}`)
  }

  return refusals
}

export const colorLog = (text: string) => {
  return mapLines(escapeHtml(text), colorLine)
}

export const REFUSAL = `$ npm install moment\n\n${describeRefusals(refuse(['moment']))}`
export const AUDIT = describeAudit(refuse(AUDITED))
const DETAIL = /^ {2}(?:Why|Source): /u

const shorten = (text: string) => {
  const lines = text.split('\n').filter(Boolean)
  const shown = lines.filter((line) => {
    return !DETAIL.test(line)
  })

  return [
    ...colorLog(shown.join('\n')).split('\n'),
    `<span class="detail">… +${lines.length - shown.length} lines: why, and the source</span>`
  ]
}

const listNames = (names: readonly string[], isBuiltIn: boolean) => {
  return refuse(names)
    .filter(({ rule }) => {
      return (rule.builtIn ?? false) === isBuiltIn
    })
    .map(({ name }) => {
      return name
    })
}

const ADDED = ['moment', 'axios', 'styled-components'] as const
const OWN_RULES = addRules(FACTS, [
  ['axios', { use: 'fetch' }],
  ['styled-components', { use: 'Tailwind CSS' }]
])
const OUTGROWN = ['moment', 'ts-node', 'react-textarea-autosize'] as const
const OLD_WEBSITE = [
  'moment',
  'node-fetch',
  'lazysizes',
  'lodash.clonedeep',
  'react-query'
] as const

const ENDING = ' is not used in this project.'

const hideEndingFromYarn = (line: string) => {
  return line.replace(ENDING, `<span class="ending">${ENDING}</span>`)
}

export const SESSION = printSession([
  {
    id: 'feature',
    label: 'New feature',
    prompt: 'Add a page to book a room.',
    steps: [
      ...run('add', ADDED.join(' ')),
      ...printResult(
        shorten(describeRefusals(refuse(ADDED, OWN_RULES), '')).map(
          hideEndingFromYarn
        )
      ),
      ...say(
        'plutot is right, I do not need these libraries. Temporal, fetch and Tailwind CSS do the job.'
      ),
      ...write('src/pages/booking.tsx', [
        'const day = Temporal.PlainDate.from(room.date)',
        "const rooms = await fetch('/api/rooms')",
        '<form className="grid gap-4">'
      ])
    ]
  },
  {
    id: 'audit',
    label: 'Audit',
    prompt: 'Audit the libraries of my site.',
    steps: [
      ...run('runner', 'plutot check'),
      ...printResult(shorten(describeAudit(refuse(OLD_WEBSITE)))),
      ...say(
        `You can delete ${printList(listNames(OLD_WEBSITE, true))}. Then ${printList(listNames(OLD_WEBSITE, false))} becomes @tanstack/react-query. Shall I start?`
      )
    ]
  },
  {
    id: 'upgrade',
    label: 'Upgrade',
    prompt: 'What could I delete with Node.js 26 and the browsers of today?',
    steps: [
      ...run('runner', 'plutot check --node 26 --browsers "baseline 2026"'),
      ...printResult(shorten(describeAudit(refuse(OUTGROWN)))),
      ...say(
        'All three: Node.js and the browsers do their job now. Shall I remove them?'
      )
    ]
  }
])

const describeReplaced = (
  name: string,
  { with: use, needs = {}, otherwise = '' }: Replacement,
  target: Target
) => {
  return {
    name,
    native: use.split(', ')[0] ?? use,
    missing: matchHasNeeds(target, needs) ? null : printNeeds(needs),
    meanwhile: otherwise
  }
}

const describePlatform = ({ year, node }: (typeof PLATFORMS)[number]) => {
  const target = createTargetReader(WEBSITE, {
    node,
    browsers: `baseline ${year}`
  })('.')
  const packages = REPLACED_BY_PLATFORM.map((name) => {
    return describeReplaced(name, recommended.replace[name], target)
  })

  return { year, node, packages }
}

export const VERSIONS = printVersions(PLATFORMS.map(describePlatform))
