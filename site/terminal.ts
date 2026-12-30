import { escapeHtml } from './html.ts'
import { printTyped } from './managers.ts'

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

type Case = {
  id: string
  label: string
  prompt: string
  steps: readonly string[]
}

const DELAYS_MS = { asked: 0, call: 550, say: 450, first: 500, result: 70 }
const WORD_MS = 32
const LINE = /^<p class="(?<kind>\w+)(?: (?<place>first))?">(?<html>.*)<\/p>$/su

export const say = (text: string) => {
  return [`<p class="say">${escapeHtml(text)}</p>`]
}

export const run = (kind: 'add' | 'runner', rest: string) => {
  return [`<p class="call"><b>Bash</b>${printTyped(kind, rest)}</p>`]
}

export const printResult = (lines: readonly string[]) => {
  return lines.map((line, index) => {
    return `<p class="result${index === 0 ? ' first' : ''}">${line}</p>`
  })
}

export const write = (file: string, lines: readonly string[]) => {
  const added = lines.map((line) => {
    return `<span class="added">+ ${escapeHtml(line)}</span>`
  })

  return [`<p class="call"><b>Write</b>(${file})</p>`, ...printResult(added)]
}

const readDelay = (kind = '', place = '') => {
  return (
    Object.entries(DELAYS_MS).find(([name]) => {
      return name === (place || kind)
    })?.[1] ?? 0
  )
}

const streamSteps = (steps: readonly string[]) => {
  let clock = 0

  return steps.map((step) => {
    const { kind, place, html = '' } = LINE.exec(step)?.groups ?? {}
    clock += readDelay(kind, place)
    const start = clock

    if (kind !== 'say') {
      return step.replace('<p ', `<p style="--at:${start}" `)
    }

    const words = html.split(' ').map((word) => {
      clock += WORD_MS

      return `<span style="--at:${clock}">${word}</span>`
    })

    return `<p class="say" style="--at:${start}">${words.join(' ')}</p>`
  })
}

const printWindow = (content: string) => {
  return `<figure class="terminal session"><figcaption><span class="dots" aria-hidden="true"></span>booking-app: claude</figcaption>
<div class="log">${content}</div></figure>`
}

export const printPrompts = (prompts: readonly (readonly string[])[]) => {
  const typed = prompts.map((lines) => {
    return `<p class="asked prompt">${lines.join('<br>')}</p>`
  })

  return printWindow(typed.join(''))
}

const printCase = ({ id, prompt, steps }: Case, index: number) => {
  const lines = [
    `<p class="asked prompt">${escapeHtml(prompt)}</p>`,
    ...streamSteps(steps)
  ]

  return `<div class="case" data-case="${id}"${index === 0 ? ' data-shown' : ''}>${lines.join('')}</div>`
}

export const printSession = (cases: readonly Case[]) => {
  const tabs = cases.map(({ id, label }, index) => {
    return `<button type="button" data-show-case="${id}" aria-pressed="${index === 0}">${label}</button>`
  })

  return `<div class="demo"><div class="cases"><button type="button" class="control">Pause</button><div role="group" aria-label="What you ask your agent">${tabs.join('')}</div></div>
${printWindow(cases.map(printCase).join(''))}<p class="hint">This project follows both lists, and runs on Node.js 26.</p></div>`
}
