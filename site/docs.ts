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
    name: 'Clean your project',
    accent: 'green',
    description:
      'Remove the packages that your Node.js and your browsers made useless.'
  },
  {
    folder: 'docs/rules/',
    file: 'rules.md',
    name: 'Write your rules',
    accent: 'violet',
    description: 'Refuse a package, keep it in one folder, or lift a rule.'
  },
  {
    folder: 'docs/share/',
    file: 'share.md',
    name: 'Share one list',
    accent: 'rose',
    description:
      'One package holds the choices of a team, for every repository.'
  },
  {
    folder: 'docs/ci/',
    file: 'ci.md',
    name: 'Check pull requests',
    accent: 'amber',
    description: 'Fail a pull request that adds a refused package.'
  },
  {
    folder: 'docs/questions/',
    file: 'questions.md',
    name: 'Questions',
    accent: 'teal',
    description: 'Safety, versions, Docker, and why it is not in Rust.'
  },
  {
    folder: 'docs/agents/',
    file: 'agents.md',
    name: 'Prompt and skill',
    accent: 'rose',
    description: 'A prompt to copy, a skill to install, and pages in Markdown.'
  }
] as const

const PACKAGES = {
  folder: 'packages/',
  name: 'Find a package',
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
<h2>For agents</h2>
<ul role="list">${printLinks(agents)}<li data-accent="rose"><a href="/plutot/llms.txt">llms.txt</a></li><li data-accent="rose"><a href="/plutot/recommended.json">Rules in JSON</a></li></ul>
</nav>`
}
