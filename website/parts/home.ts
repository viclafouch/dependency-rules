export const PROMPTS_BEFORE = [
  'Build a booking app for my hotel with <b>Drizzle</b>, <b>Postgres</b> and <b>Tailwind</b>. Guests pick their dates, pay online and get an email. I also want a dashboard with all the bookings.',
  'Add a page to cancel a booking. Use <b>Drizzle</b> and <b>Tailwind</b> like everywhere else.'
] as const
export const PROMPTS_AFTER = [
  'Build a booking app for my hotel. Guests pick their dates, pay online and get an email. I also want a dashboard with all the bookings.',
  'Add a page to cancel a booking.'
] as const

const STEPS = [
  {
    title: 'Plug it in, once',
    text: 'One command adds a check to your package manager. Commit it, and it follows the project.',
    screen: [
      '<span class="typed">$ plutot init</span>',
      '<span class="allowed">✓ Installs follow your rules.</span>'
    ]
  },
  {
    title: 'Each install asks plutot',
    text: 'It compares the new packages with your rules. Those you have stay.',
    screen: [
      '<span class="typed">$ pnpm add zod moment</span>',
      '<span class="detail">zod: no rule. moment: one rule.</span>'
    ]
  },
  {
    title: 'A refusal stops it',
    text: 'The install fails, and says what to use. Your agent reads it and corrects itself, with no new prompt.',
    screen: [
      '<span class="refused">✗ moment is not used here.</span>',
      '<span class="instead">Use instead: Temporal</span>'
    ]
  }
] as const

const DEPENDENCIES = [
  { name: 'lodash.clonedeep', version: '^4.5.0', isDropped: true },
  { name: 'moment', version: '^2.30.1', isDropped: true },
  { name: 'node-fetch', version: '^3.3.2', isDropped: true },
  { name: 'numeral', version: '^2.0.6', isDropped: true },
  { name: 'react', version: '^19.2.0', isDropped: false },
  { name: 'uuidv4', version: '^6.2.13', isDropped: true },
  { name: 'zod', version: '^4.1.12', isDropped: false }
] as const

export const printSteps = () => {
  const steps = STEPS.map(({ title, text, screen }) => {
    const lines = screen.map((line) => {
      return `<span class="line">${line}</span>`
    })

    return `<li><div class="terminal"><pre>${lines.join('')}</pre></div><h3>${title}</h3><p>${text}</p></li>`
  })

  return `<ol class="steps">${steps.join('')}</ol>`
}

export const printDiff = () => {
  const dropped = DEPENDENCIES.filter(({ isDropped }) => {
    return isDropped
  })
  const lines = DEPENDENCIES.map(({ name, version, isDropped }, index) => {
    const end = index === DEPENDENCIES.length - 1 ? '' : ','
    const text = `    "${name}": "${version}"${end}`

    return isDropped
      ? `<del style="--turn:${dropped.findIndex((other) => {
          return other.name === name
        })}">${text}</del>`
      : `<span>${text}</span>`
  })

  return `<figure class="terminal diff"><figcaption>package.json<strong>${dropped.length} fewer packages</strong></figcaption><pre tabindex="0" aria-label="A package.json that loses ${dropped.length} packages"><span>  "dependencies": {</span>${lines.join('')}<span>  }</span></pre></figure>`
}
