import { escapeHtml } from './html.ts'

type Rules = Readonly<Record<string, { use?: string; why?: string }>>

const SWAPS = [
  { before: 'request', after: 'fetch' },
  { before: 'node-sass', after: 'sass' },
  { before: 'left-pad', after: 'padStart()' },
  { before: 'react-scripts', after: 'Vite' },
  { before: 'faker', after: '@faker-js/faker' },
  { before: 'tsup', after: 'tsdown' }
] as const

const readReason = (before: string, after: string, rules: Rules) => {
  const { use = '', why = '' } = rules[before] ?? {}

  if (!use.includes(after)) {
    throw new Error(
      `No rule replaces ${before} with ${after}: change site/swaps.ts`
    )
  }

  return why.split(/(?<=\.) /u)[0] ?? why
}

const printRefused = (name: string) => {
  return `<span class="refused-name"><span class="unseen">Refused: </span><s>${escapeHtml(name)}</s></span>`
}

const ARROW =
  '<span class="rather"><span lang="fr" aria-hidden="true">plutôt</span></span>'

const printInstead = (name: string) => {
  return `<span class="instead-name"><span class="unseen">Use instead: </span>${escapeHtml(name)}</span>`
}

export const printSwap = (before: string, after: string) => {
  return `<p class="swap">${printRefused(before)}${ARROW}${printInstead(after)}</p>`
}

export const printSwaps = (rules: Rules) => {
  const rows = SWAPS.map(({ before, after }) => {
    return `<li>${printSwap(before, after)}<p class="reason">${escapeHtml(readReason(before, after, rules))}</p></li>`
  })

  return `<div class="swaps"><div class="swap-heads" aria-hidden="true"><span>Refused</span><span></span><span>Use instead</span><span>Because</span></div><ul role="list">${rows.join('')}</ul></div>`
}
