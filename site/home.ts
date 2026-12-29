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
const DROPPED = ['moment', 'axios', 'uuid', 'dotenv', 'swiper'] as const

const printTool = ({ name, logo }: Tool) => {
  return `<li>${logo === undefined ? '' : readLogo(logo)}${name}</li>`
}

export const printHolds = () => {
  const columns = HOLDS.map(({ what, tools }) => {
    return `<li><h3>${what}</h3><ul role="list">${tools.map(printTool).join('')}</ul></li>`
  })

  return `<ul class="holds" role="list">${columns.join('')}<li class="ours"><h3>What comes in</h3><ul role="list"><li><img src="/plutot/icon.svg" alt="" width="24" height="24">plutot</li></ul></li></ul>`
}

export const printShelf = () => {
  const dropped = DROPPED.map((name) => {
    return `<span class="box dropped">${name}</span>`
  })

  return `${dropped.join('')}<span class="box kept">your code</span>`
}
