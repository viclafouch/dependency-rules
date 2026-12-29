import { escapeHtml } from './html.ts'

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

export const say = (text: string) => {
  return `<p class="say">${escapeHtml(text)}</p>`
}

const printCall = (tool: string, input: string) => {
  return `<p class="call"><b>${tool}</b>(${input})</p>`
}

export const runCommand = (command: string) => {
  return printCall('Bash', escapeHtml(command))
}

export const printResult = (lines: readonly string[]) => {
  return lines
    .map((line, index) => {
      return `<p class="result${index === 0 ? ' first' : ''}">${line}</p>`
    })
    .join('')
}

export const write = (file: string, lines: readonly string[]) => {
  const added = lines.map((line) => {
    return `<span class="added">+ ${escapeHtml(line)}</span>`
  })

  return `${printCall('Write', file)}${printResult(added)}`
}

const printCase = ({ id, prompt, steps }: Case, index: number) => {
  return `<div class="case" data-case="${id}"${index === 0 ? ' data-shown' : ''}><p class="asked">${escapeHtml(prompt)}</p>${steps.join('')}</div>`
}

export const printSession = (cases: readonly Case[]) => {
  const tabs = cases.map(({ id, label }, index) => {
    return `<button type="button" data-show-case="${id}" aria-pressed="${index === 0}">${label}</button>`
  })

  return `<div class="demo"><div class="cases"><button type="button" class="control">Pause</button><div role="group" aria-label="What you ask your agent">${tabs.join('')}</div></div>
<figure class="terminal session"><figcaption><span class="dots" aria-hidden="true"></span>booking-app: claude</figcaption>
<div class="log">${cases.map(printCase).join('')}</div></figure></div>`
}
