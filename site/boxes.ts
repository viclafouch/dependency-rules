import { escapeHtml } from './html.ts'
import lanes from './lanes.json' with { type: 'json' }

const LONGEST_LABEL = 15

export const PAIRS = lanes.flatMap(({ pairs }) => {
  return pairs
})

const longLabel = PAIRS.flatMap(({ before, after }) => {
  return [before, after]
}).find((label) => {
  return label.length > LONGEST_LABEL
})

if (longLabel !== undefined) {
  throw new Error(
    `"${longLabel}" does not fit on a box: change site/lanes.json`
  )
}

const printTrack = (labels: readonly string[], kind: string) => {
  const slots = [...labels, ...labels].map((label) => {
    return `<div class="slot"><div class="box ${kind}"><b>${escapeHtml(label)}</b></div></div>`
  })

  return `<div class="track">${slots.join('')}</div>`
}

export const LANES = lanes
  .map(({ seconds, pairs }) => {
    const before = pairs.map((pair) => {
      return pair.before
    })
    const after = pairs.map((pair) => {
      return pair.after
    })

    return `<div class="lane" style="--time:${seconds}s"><div class="before">${printTrack(before, 'old')}</div><div class="after">${printTrack(after, 'new')}</div></div>`
  })
  .join('\n')

const PAIRS_ON_A_PHONE = ['request', 'node-sass', 'left-pad', 'react-scripts']

export const PHONE_PAIRS = PAIRS.filter(({ before }) => {
  return PAIRS_ON_A_PHONE.includes(before)
})
  .map(({ before, after }) => {
    return `<li><span class="box old"><b>${escapeHtml(before)}</b></span><span class="unseen"> becomes </span><span class="box new"><b>${escapeHtml(after)}</b></span></li>`
  })
  .join('\n')

export const printSwap = (before: string, after: string) => {
  return `<div class="swap" aria-hidden="true"><div class="box old refused"><b>${escapeHtml(before)}</b></div><div class="box new"><b>${escapeHtml(after)}</b></div></div>`
}
