import { escapeHtml, printCode, printCopyButton } from './html.ts'
import { readLogo } from './logos.ts'

export const MANAGERS = [
  {
    id: 'npm',
    name: 'npm',
    runner: 'npx',
    refusesWith: 'npm install'
  },
  {
    id: 'pnpm',
    name: 'pnpm',
    runner: 'pnpm dlx',
    refusesWith: 'pnpm add'
  },
  {
    id: 'bun',
    name: 'Bun',
    runner: 'bunx',
    refusesWith: 'bun add'
  },
  {
    id: 'aube',
    name: 'aube',
    runner: 'aubx',
    refusesWith: 'aube add'
  },
  {
    id: 'yarn',
    name: 'Yarn',
    runner: 'yarn dlx',
    refusesWith: 'npm install'
  }
] as const

type Manager = (typeof MANAGERS)[number]

const NO_INSTALL_CHECK = `Yarn has no way to refuse a package during an install. Run <code>plutot check</code> in the CI: it refuses the same packages there.`

const printForEach = (print: (manager: Manager) => string) => {
  return MANAGERS.map((manager) => {
    return `<div data-for="${manager.id}"><p class="for-name">${manager.name}</p>${print(manager)}</div>`
  }).join('')
}

const printPicker = (content: string) => {
  const buttons = MANAGERS.map(({ id, name }) => {
    return `<button type="button" data-manager-choice="${id}">${readLogo(id)}${name}</button>`
  })

  return `<div class="managed"><div class="picker" role="group" aria-label="Your package manager">${buttons.join('')}</div>${content}</div>`
}

const OLD_YARN =
  '<p class="no-way">With Yarn 1, run it with <code>npx</code>.</p>'

const matchIsSetup = (command: string) => {
  return command.startsWith('plutot init')
}

export const printCommand = (command: string) => {
  return printPicker(
    printForEach(({ id, runner }) => {
      return id === 'yarn' && matchIsSetup(command)
        ? `<p class="no-way">${NO_INSTALL_CHECK}</p>`
        : `${printCode(`${runner} ${command}`, 'shell')}${id === 'yarn' ? OLD_YARN : ''}`
    })
  )
}

export const printCommandInMarkdown = (command: string) => {
  const shown = MANAGERS.filter(({ id }) => {
    return id !== 'yarn' || !matchIsSetup(command)
  })
  const width = Math.max(
    ...shown.map(({ runner }) => {
      return `${runner} ${command}`.length
    })
  )
  const lines = shown.map(({ id, name, runner }) => {
    return `${`${runner} ${command}`.padEnd(width)}  # ${id === 'yarn' ? 'Yarn 2 or later, else npx' : name}`
  })

  return `\`\`\`bash\n${lines.join('\n')}\n\`\`\``
}

export const printHeroCommand = () => {
  return printPicker(
    printForEach(({ id, runner }) => {
      const text = `${runner} plutot check`

      return `<div class="command"><code>${escapeHtml(text)}</code>${printCopyButton(text, 'Copy', 'copy')}</div>${id === 'yarn' ? OLD_YARN : ''}`
    })
  )
}
