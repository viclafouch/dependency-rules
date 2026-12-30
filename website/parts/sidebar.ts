import { escapeHtml } from './html.ts'

export const DOCS = [
  {
    folder: 'docs/',
    file: 'start.md',
    name: 'Get started',
    accent: 'blue',
    description:
      'Look at your project first, then set plutot up in one command.'
  },
  {
    folder: 'docs/config/',
    file: 'config.md',
    name: 'Config',
    accent: 'violet',
    description:
      'Every field of plutot.config.ts: replace, block, allow, newPackages, overrides, recommended and extends.'
  },
  {
    folder: 'docs/check/',
    file: 'check.md',
    name: 'Check and CI',
    accent: 'green',
    description:
      'The plutot check command: what to remove, replace or update, and how to run it in a CI or a Git hook.'
  },
  {
    folder: 'docs/agents/',
    file: 'agents.md',
    name: 'AI agents',
    accent: 'rose',
    description: 'A prompt to copy, a skill to install, and pages in Markdown.'
  },
  {
    folder: 'docs/qa/',
    file: 'qa.md',
    name: 'Q&A',
    accent: 'teal',
    description:
      'How it works, safety, versions, Docker, and why it is not in Rust.'
  }
] as const

const RULES = { folder: 'rules/', name: 'Rules', accent: 'amber' } as const
const [START, CONFIG, ...OTHERS] = DOCS
const PAGES = [START, CONFIG, RULES, ...OTHERS]

export const readAccent = (folder: string) => {
  return (
    PAGES.find((page) => {
      return page.folder === folder
    })?.accent ?? 'blue'
  )
}

export const printSidebar = (current: string) => {
  const links = PAGES.map(({ folder, name, accent }) => {
    const mark = folder === current ? ' aria-current="page"' : ''

    return `<li data-accent="${accent}"><a href="/plutot/${folder}"${mark}>${escapeHtml(name)}</a></li>`
  })

  return `<nav class="sidebar" aria-label="Documentation">
<h2>Docs</h2>
<ul role="list">${links.join('')}</ul>
</nav>`
}
