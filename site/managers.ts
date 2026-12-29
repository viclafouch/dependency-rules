import { escapeHtml, printCode, printCopyButton } from './html.ts'
import { readLogo } from './logos.ts'

export const MANAGERS = [
  {
    id: 'npm',
    name: 'npm',
    runner: 'npx',
    add: 'npm install',
    ciRunner: 'npx --yes',
    globalName: ''
  },
  {
    id: 'pnpm',
    name: 'pnpm',
    runner: 'pnpm dlx',
    add: 'pnpm add',
    ciRunner: 'pnpm dlx',
    globalName: 'pnpm'
  },
  {
    id: 'bun',
    name: 'Bun',
    runner: 'bunx',
    add: 'bun add',
    ciRunner: 'bunx',
    globalName: 'bun'
  },
  {
    id: 'aube',
    name: 'aube',
    runner: 'aubx',
    add: 'aube add',
    ciRunner: 'aubx',
    globalName: '@endevco/aube'
  },
  {
    id: 'yarn',
    name: 'Yarn',
    runner: 'yarn dlx',
    add: 'yarn add',
    ciRunner: 'npx --yes',
    globalName: ''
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

const createGithubJob = ({ globalName, ciRunner }: Manager) => {
  const setupStep =
    globalName === '' ? '' : `\n      - run: npm install --global ${globalName}`

  return `name: plutot
on: pull_request

jobs:
  plutot:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0${setupStep}
      - run: ${ciRunner} plutot check --base "origin/\${{ github.base_ref }}"`
}

const createGitlabJob = ({ globalName, ciRunner }: Manager) => {
  const setupStep =
    globalName === '' ? '' : `\n    - npm install --global ${globalName}`

  return `plutot:
  image: node:26
  variables:
    GIT_DEPTH: 0
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
  script:${setupStep}
    - ${ciRunner} plutot check --base "$CI_MERGE_REQUEST_DIFF_BASE_SHA"`
}

const JOBS = { github: createGithubJob, gitlab: createGitlabJob } as const

export const printJob = (host: keyof typeof JOBS) => {
  return printPicker(
    printForEach((manager) => {
      return printCode(JOBS[host](manager), 'yaml')
    })
  )
}

export const printJobInMarkdown = (host: keyof typeof JOBS) => {
  return MANAGERS.map((manager) => {
    return `With ${manager.name}:\n\n\`\`\`yaml\n${JOBS[host](manager)}\n\`\`\``
  }).join('\n\n')
}

export const printHeroCommand = () => {
  return printPicker(
    printForEach(({ id, runner }) => {
      const text = `${runner} plutot check`

      return `<div class="command"><code>${escapeHtml(text)}</code>${printCopyButton(text, 'Copy', 'copy')}</div>${id === 'yarn' ? OLD_YARN : ''}`
    })
  )
}
