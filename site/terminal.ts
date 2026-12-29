import { escapeHtml } from './html.ts'
import { MANAGERS } from './managers.ts'

export const colorLine = (line: string, kind: string) => {
  const colored = line.replace(
    /^(?<mark>[✗✓])/u,
    '<span class="mark">$<mark></span>'
  )

  return `<span class="${kind}">${colored}</span>`
}

export const printTerminal = (title: string, content: string) => {
  const lines = content.split('\n').map((line) => {
    return `<span class="line">${line === '' ? ' ' : line}</span>`
  })

  return `<figure class="terminal"><figcaption>${title}</figcaption><pre tabindex="0" aria-label="${title}">${lines.join('')}</pre></figure>`
}

type Step = { html: string; wait: number }

type Case = {
  id: string
  label: string
  prompt: string
  crossedOut?: string
  steps: readonly Step[]
}

const THINKING_MS = 1100
const RUNNING_MS = 700
const LINE_MS = 130

export const say = (text: string): Step => {
  return {
    html: `<p class="say">${escapeHtml(text)}</p>`,
    wait: THINKING_MS
  }
}

const printCall = (tool: string, input: string) => {
  return `<p class="call"><b>${tool}</b>(${input})</p>`
}

const printForManagers = (
  print: (manager: (typeof MANAGERS)[number]) => string
) => {
  return MANAGERS.map((manager) => {
    return `<span class="typed" data-for="${manager.id}">${escapeHtml(print(manager))}</span>`
  }).join('')
}

export const install = (names: string): Step => {
  const command = printForManagers(({ refusesWith }) => {
    return `${refusesWith} ${names}`
  })

  return { html: printCall('Bash', command), wait: RUNNING_MS }
}

export const runCheck = (options = ''): Step => {
  const command = printForManagers(({ runner }) => {
    return `${runner} plutot check${options}`
  })

  return { html: printCall('Bash', command), wait: RUNNING_MS }
}

export const write = (file: string): Step[] => {
  return [
    { html: printCall('Write', file), wait: RUNNING_MS },
    {
      html: `<p class="result first">Wrote the page</p>`,
      wait: RUNNING_MS
    }
  ]
}

export const printResult = (lines: readonly string[]): Step[] => {
  return lines.map((line, index) => {
    return {
      html: `<p class="result${index === 0 ? ' first' : ''}">${line}</p>`,
      wait: index === 0 ? THINKING_MS : LINE_MS
    }
  })
}

const printCase = (
  { id, prompt, crossedOut = '', steps }: Case,
  index: number
) => {
  const asked = `<p class="asked" data-wait="0">${escapeHtml(prompt)}</p>`
  const rest = steps.map(({ html, wait }) => {
    return html.replace('<p ', `<p data-wait="${wait}" `)
  })

  return `<div class="case" data-case="${id}" data-prompt="${escapeHtml(prompt)}" data-crossed-out="${escapeHtml(crossedOut)}"${index === 0 ? '' : ' hidden'}>${asked}${rest.join('')}</div>`
}

export const printSession = (cases: readonly Case[]) => {
  const tabs = cases.map(({ id, label }, index) => {
    return `<button type="button" data-show-case="${id}" aria-pressed="${index === 0}">${label}</button>`
  })

  return `<div class="demo"><div class="cases" hidden><div role="group" aria-label="What you ask your agent">${tabs.join('')}</div><button type="button" class="control" hidden>Pause</button></div>
<figure class="terminal session"><figcaption><span class="dots" aria-hidden="true"></span>booking-app: claude</figcaption>
<div class="log" tabindex="0" role="region" aria-label="A session with an agent">${cases.map(printCase).join('')}</div>
<p class="working" aria-hidden="true">Working…</p>
<div class="input" aria-hidden="true"><span class="keys"></span><span class="crossed"></span></div></figure></div>`
}
