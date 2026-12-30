import { readLogo } from './logos.ts'

type Tool = { name: string; logo?: Parameters<typeof readLogo>[0] }

const HOLDS: readonly { what: string; tools: readonly Tool[] }[] = [
  {
    what: 'How it is written',
    tools: [
      { name: 'ESLint', logo: 'eslint' },
      { name: 'Oxlint', logo: 'oxlint' },
      { name: 'Biome', logo: 'biome' }
    ]
  },
  {
    what: 'What fits together',
    tools: [{ name: 'TypeScript', logo: 'typescript' }]
  },
  {
    what: 'What nobody uses',
    tools: [{ name: 'Knip', logo: 'knip' }, { name: 'Fallow' }]
  },
  {
    what: 'What it does',
    tools: [
      { name: 'Vitest', logo: 'vitest' },
      { name: 'Jest', logo: 'jest' }
    ]
  }
]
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
    text: 'The install fails, and says what to use. You, or your agent, go on with that.',
    screen: [
      '<span class="refused">✗ moment is not used here.</span>',
      '<span class="instead">Use instead: Temporal</span>'
    ]
  }
] as const

const DEPENDENCIES = [
  { name: 'axios', version: '^1.13.2', isDropped: true },
  { name: 'dotenv', version: '^17.2.3', isDropped: true },
  { name: 'moment', version: '^2.30.1', isDropped: true },
  { name: 'react', version: '^19.2.0', isDropped: false },
  { name: 'swiper', version: '^12.0.3', isDropped: true },
  { name: 'uuid', version: '^13.0.0', isDropped: true },
  { name: 'zod', version: '^4.1.12', isDropped: false }
] as const

const printTool = ({ name, logo }: Tool) => {
  return `<li>${logo === undefined ? '' : readLogo(logo)}${name}</li>`
}

export const printHolds = () => {
  const columns = HOLDS.map(({ what, tools }) => {
    return `<li><h3>${what}</h3><ul role="list">${tools.map(printTool).join('')}</ul></li>`
  })

  return `<ul class="holds" role="list">${columns.join('')}<li class="ours"><h3>What comes in</h3><ul role="list"><li><img src="/plutot/icon.svg" alt="" width="24" height="24">plutot</li></ul></li></ul>`
}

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
