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
    folder: 'docs/how/',
    file: 'how.md',
    name: 'How it works',
    accent: 'teal',
    description:
      'What happens during an install, and where plutot plugs into each package manager.'
  },
  {
    folder: 'docs/clean/',
    file: 'clean.md',
    name: 'Remove and update',
    accent: 'green',
    description:
      'Remove the packages that you no longer need, and see which updates let more of them go.'
  },
  {
    folder: 'docs/rules/',
    file: 'rules.md',
    name: 'Refuse a package',
    accent: 'violet',
    description: 'Refuse a package, keep it in one folder, or lift a rule.'
  },
  {
    folder: 'docs/share/',
    file: 'share.md',
    name: 'Share your rules',
    accent: 'rose',
    description: 'Write your rules once, and use them in all your projects.'
  },
  {
    folder: 'docs/ci/',
    file: 'ci.md',
    name: 'Check in your CI',
    accent: 'amber',
    description:
      'Stop a refused package in any CI, with or without pull requests, or in a Git hook.'
  },
  {
    folder: 'docs/questions/',
    file: 'questions.md',
    name: 'Common questions',
    accent: 'teal',
    description: 'Safety, versions, Docker, and why it is not in Rust.'
  },
  {
    folder: 'docs/agents/',
    file: 'agents.md',
    name: 'Set up your AI agent',
    accent: 'rose',
    description: 'A prompt to copy, a skill to install, and pages in Markdown.'
  }
] as const

const PACKAGES = {
  folder: 'packages/',
  name: 'Find a replacement',
  accent: 'blue'
} as const

export const readAccent = (folder: string) => {
  return (
    [...DOCS, PACKAGES].find((page) => {
      return page.folder === folder
    })?.accent ?? 'blue'
  )
}

type LinkParams = {
  current: string
  page: { folder: string; name: string; accent: string }
}

const printLink = ({ current, page }: LinkParams) => {
  const isCurrent = current === page.folder

  return `<li data-accent="${page.accent}"><a href="/plutot/${page.folder}"${isCurrent ? ' aria-current="page"' : ''}>${page.name}</a></li>`
}

export const printSidebar = (current: string) => {
  const agents = DOCS.filter(({ folder }) => {
    return folder === 'docs/agents/'
  })
  const guides = DOCS.filter(({ folder }) => {
    return folder !== 'docs/agents/'
  })
  const printLinks = (pages: readonly LinkParams['page'][]) => {
    return pages
      .map((page) => {
        return printLink({ current, page })
      })
      .join('')
  }

  return `<nav class="sidebar" aria-label="Documentation">
<h2>Docs</h2>
<ul role="list">${printLinks([...guides, PACKAGES])}</ul>
<h2>For AI agents</h2>
<ul role="list">${printLinks(agents)}<li data-accent="rose"><a href="/plutot/llms.txt">llms.txt</a></li><li data-accent="rose"><a href="/plutot/recommended.json">Rules in JSON</a></li></ul>
</nav>`
}
