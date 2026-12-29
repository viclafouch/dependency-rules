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

const printAdd = (name: string) => {
  return MANAGERS.map(({ id, refusesWith }) => {
    return `<span class="typed" data-for="${id}">$ ${refusesWith} ${name}</span>`
  }).join('')
}

const printTalk = (who: 'agent' | 'you', text: string) => {
  return `<span class="${who}"><b>${who === 'you' ? 'You' : 'Agent'}</b> ${text}</span>`
}

export const printSession = (refusal: string) => {
  return printTerminal(
    'Your agent, at work',
    [
      printTalk('you', 'Show the date of each booking.'),
      '',
      printTalk('agent', 'I will add moment to format the dates.'),
      '',
      printAdd('moment'),
      '',
      refusal,
      '',
      printTalk(
        'agent',
        'moment is refused here, and Temporal is built in. I will use it.'
      ),
      '',
      '<span class="allowed"><span class="mark">✓</span> The dates show. No package was added.</span>'
    ].join('\n')
  )
}
