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
