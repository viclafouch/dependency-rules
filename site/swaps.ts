import { escapeHtml } from './html.ts'

type Rules = Readonly<Record<string, { use?: string; why?: string }>>

type Swap = { before: readonly string[]; after: string }

const SWAPS: readonly Swap[] = [
  { before: ['moment', 'date-fns', 'dayjs'], after: 'Temporal' },
  { before: ['axios', 'request', 'node-fetch'], after: 'fetch' },
  { before: ['sass', 'node-sass'], after: 'CSS' },
  { before: ['uuid', 'nanoid'], after: 'randomUUID()' },
  { before: ['dotenv'], after: 'node --env-file' },
  { before: ['react-scripts', 'webpack'], after: 'Vite' }
]
const KNOWN_TO_ALL = 2

const readReason = ({ before, after }: Swap, rules: Rules) => {
  const wrong = before.find((name) => {
    return !rules[name]?.use?.toLowerCase().includes(after.toLowerCase())
  })

  if (wrong !== undefined) {
    throw new Error(`No rule replaces ${wrong} with ${after}`)
  }

  const [first = ''] = before
  const why = rules[first]?.why ?? ''

  return why.split(/(?<=\.) /u)[0] ?? why
}

const ARROW =
  '<span class="rather"><span lang="fr" aria-hidden="true">plutôt</span></span>'

const printSwap = ({ before, after }: Swap) => {
  const names = before.map((name) => {
    return `<span class="refused-name"><s>${escapeHtml(name)}</s></span>`
  })

  return `<p class="swap"><span class="refused-names"><span class="unseen">Refused: </span>${names.join(' ')}</span>${ARROW}<span class="instead-name"><span class="unseen">Use instead: </span>${escapeHtml(after)}</span></p>`
}

export const SHORT_SWAPS = {
  html: SWAPS.slice(0, KNOWN_TO_ALL).map(printSwap).join(''),
  text: SWAPS.slice(0, KNOWN_TO_ALL)
    .map(({ before, after }) => {
      return `- ${before.join(', ')}: rather ${after}`
    })
    .join('\n')
}

export const printSwaps = (rules: Rules) => {
  const rows = SWAPS.map((swap) => {
    return `<li>${printSwap(swap)}<p class="reason">${escapeHtml(readReason(swap, rules))}</p></li>`
  })

  return `<div class="swaps"><div class="swap-heads" aria-hidden="true"><span>Refused</span><span></span><span>Use instead</span><span>Because</span></div><ul role="list">${rows.join('')}</ul></div>`
}
