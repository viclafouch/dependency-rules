import { escapeHtml, printCode, printCopyButton } from './html.ts'
import { readLogo } from './logos.ts'

const MANAGERS = [
  {
    id: 'pnpm',
    name: 'pnpm',
    runner: 'pnpm dlx',
    add: 'pnpm add'
  },
  {
    id: 'npm',
    name: 'npm',
    runner: 'npx',
    add: 'npm install'
  },
  {
    id: 'bun',
    name: 'Bun',
    runner: 'bunx',
    add: 'bun add'
  },
  {
    id: 'aube',
    name: 'aube',
    runner: 'aubx',
    add: 'aube add'
  },
  {
    id: 'yarn',
    name: 'Yarn',
    runner: 'yarn dlx',
    add: 'yarn dlx plutot check'
  }
] as const

type Manager = (typeof MANAGERS)[number]

const printForEach = (print: (manager: Manager) => string) => {
  const variants = MANAGERS.map((manager) => {
    return `<div data-for="${manager.id}"><p class="for-name">${manager.name}</p>${print(manager)}</div>`
  })

  return `<div class="variants">${variants.join('')}</div>`
}

const printPicker = (content: string) => {
  const buttons = MANAGERS.map(({ id, name }) => {
    return `<button type="button" data-manager-choice="${id}">${readLogo(id)}${name}</button>`
  })

  return `<div class="managed"><div class="picker" role="group" aria-label="Your package manager">${buttons.join('')}</div>${content}</div>`
}

const matchIsSetup = (command: string) => {
  return command.startsWith('plutot init')
}

export const printTyped = (kind: 'add' | 'runner', rest: string) => {
  const variants = MANAGERS.map((manager) => {
    return `<span class="variant" data-for="${manager.id}">(${escapeHtml(`${manager[kind]} ${rest}`)})</span>`
  })

  return `<span class="variants">${variants.join('')}</span>`
}

export const printCommand = (command: string) => {
  return printPicker(
    printForEach(({ id, runner }) => {
      return printCode(
        id === 'yarn' && matchIsSetup(command)
          ? `${runner} plutot check`
          : `${runner} ${command}`,
        'shell'
      )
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
    printForEach(({ runner }) => {
      const text = `${runner} plutot check`

      return `<div class="command"><code>${escapeHtml(text)}</code>${printCopyButton(text, 'Copy', 'copy')}</div>`
    })
  )
}
