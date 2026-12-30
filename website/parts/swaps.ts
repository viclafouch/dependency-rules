import { escapeHtml } from './html.ts'

type Rules = Readonly<Record<string, { use?: string }>>

type Swap = {
  before: readonly [string, string]
  after: string
  found?: string
  because: string
}

const SWAPS: readonly Swap[] = [
  {
    before: ['moment', 'date-fns'],
    after: 'Temporal',
    because: 'The date API of JavaScript itself.'
  },
  {
    before: ['axios', 'node-fetch'],
    after: 'fetch',
    because: 'Built into Node.js and every browser.'
  },
  {
    before: ['tsx', 'dotenv'],
    after: 'node',
    because: 'It runs .ts files and reads .env files.'
  },
  {
    before: ['@testing-library/react', 'jsdom'],
    after: 'Vitest browser',
    found: 'browser mode of Vitest',
    because: 'The tests run in a real browser.'
  },
  {
    before: ['embla-carousel-react', 'swiper'],
    after: 'CSS scroll snap',
    because: 'The browser handles the swipe.'
  },
  {
    before: ['@floating-ui/react', 'react-tooltip'],
    after: 'CSS anchors',
    found: 'CSS anchor positioning',
    because: 'CSS keeps a box beside its button.'
  },
  {
    before: ['react-textarea-autosize', 'autosize'],
    after: 'field-sizing',
    because: 'One line of CSS does it.'
  }
]
const KNOWN_TO_ALL = 2
const LONGEST_REASON = 40

const checkSwap = (
  { before, after, found = after, because }: Swap,
  rules: Rules
) => {
  const wrong = before.find((name) => {
    return !rules[name]?.use?.includes(found)
  })

  if (wrong !== undefined) {
    throw new Error(`No rule replaces ${wrong} with ${found}`)
  }

  if (because.length > LONGEST_REASON) {
    throw new Error(
      `"${because}" does not fit on one line of website/parts/swaps.ts`
    )
  }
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
      return `- Instead of ${before.join(' or ')}: ${after}`
    })
    .join('\n')
}

export const printSwaps = (rules: Rules) => {
  const rows = SWAPS.map((swap) => {
    checkSwap(swap, rules)

    return `<li>${printSwap(swap)}<p class="reason">${escapeHtml(swap.because)}</p></li>`
  })

  return `<div class="swaps"><div class="swap-heads" aria-hidden="true"><span>Refused</span><span></span><span>Use instead</span><span>Because</span></div><ul role="list">${rows.join('')}</ul></div>`
}
