import { createHash } from 'node:crypto'
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import recommended from '#rules/recommended.json' with { type: 'json' }
import opinionated from '#rules/viclafouch/opinionated.json' with { type: 'json' }
import { SCRIPT, STYLE } from './parts/assets.ts'
import { checkLinks } from './parts/check-links.ts'
import { FONT_FILES } from './parts/fonts.ts'
import {
  printDiff,
  printSteps,
  PROMPTS_AFTER,
  PROMPTS_BEFORE
} from './parts/home.ts'
import {
  escapeHtml,
  fill,
  printCode,
  printContents,
  printCopyButton,
  renderPage
} from './parts/html.ts'
import { dropLogos, printLogos, readLogo } from './parts/logos.ts'
import {
  AUDIT,
  colorLog,
  EVERY_RULE,
  REFUSAL,
  SESSION,
  VERSIONS
} from './parts/logs.ts'
import {
  printCommand,
  printCommandInMarkdown,
  printHeroCommand
} from './parts/managers.ts'
import { COUNT, PACKAGES } from './parts/packages.ts'
import { DOCS, printSidebar, readAccent } from './parts/sidebar.ts'
import { printSwaps, SHORT_SWAPS } from './parts/swaps.ts'
import { printPrompts, printTerminal } from './parts/terminal.ts'

type Page = {
  folder: string
  title: string
  description: string
  html: string
  markdown: string
}

const WEBSITE = import.meta.dirname
const ROOT = join(WEBSITE, '..')
const OUT = join(WEBSITE, 'dist')
const HOME_URL = 'https://viclafouch.github.io/plutot/'
const AGENTS = {
  'Claude Code': 'claudecode',
  Codex: 'codex',
  Cursor: 'cursor',
  Copilot: 'copilot',
  'Gemini CLI': 'gemini'
} as const
const readWebsite = (file: string) => {
  return readFileSync(join(WEBSITE, file), 'utf8')
}

const write = (file: string, content: string) => {
  const path = join(OUT, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

const PROMPT = readWebsite('snippets/prompt.txt').trim()
const CONFIG = readWebsite('snippets/config.txt').trim()
const SHORT_CONFIG = readWebsite('snippets/config-short.txt').trim()

const BLOCKS = {
  agents: { html: printLogos(AGENTS), text: Object.keys(AGENTS).join(', ') },
  audit: {
    html: printTerminal(
      'What plutot check prints, with both lists',
      colorLog(AUDIT)
    ),
    text: `\`\`\`text\n${AUDIT}\n\`\`\``
  },
  config: {
    html: printCode(CONFIG, 'ts'),
    text: `\`\`\`ts\n${CONFIG}\n\`\`\``
  },
  prompt: {
    html: `<pre class="wrap prompt" tabindex="0" aria-label="The prompt">${escapeHtml(PROMPT)}</pre>${printCopyButton(PROMPT, 'Copy the audit prompt')}`,
    text: `\`\`\`text\n${PROMPT}\n\`\`\``
  },
  refusal: {
    html: printTerminal('What your agent reads', colorLog(REFUSAL)),
    text: `\`\`\`text\n${REFUSAL}\n\`\`\``
  },
  swap: SHORT_SWAPS,
  versions: {
    html: VERSIONS,
    text: '`plutot check --node 26 --browsers "baseline 2026"` shows what a project could remove on these versions.'
  }
} as const

const COMMAND = /<!-- run (?<command>.+?) -->/gu

const createBlocks = (text: string, kind: 'html' | 'text') => {
  const print = kind === 'html' ? printCommand : printCommandInMarkdown
  const commands = [...text.matchAll(COMMAND)].map(({ groups }) => {
    const command = groups?.command ?? ''

    return [`run ${command}`, print(command)] as const
  })
  const blocks = Object.entries(BLOCKS).map(([name, block]) => {
    return [name, block[kind]] as const
  })

  return Object.fromEntries([...blocks, ...commands])
}

const wrapInDocs = (folder: string, markdown: string, content: string) => {
  return `<div class="docs">
${printSidebar(folder)}
<main class="sheet">
<p class="about"><b>plutot</b> refuses the packages that you do not want during the install, and names the ones to use instead. <a href="/plutot/">See how</a></p>
<div class="page-tools">${printCopyButton(markdown, 'Copy page', 'quiet')}<a href="index.txt">${readLogo('markdown')} View as Markdown</a></div>
${content}
</main>
${printContents(content)}
</div>`
}

const createDocsPages = () => {
  return DOCS.map(({ folder, file, name, description }): Page => {
    const text = readWebsite(`docs/${file}`)
    const markdown = dropLogos(fill(text, createBlocks(text, 'text')))

    return {
      folder,
      title: `${name} | plutot`,
      description,
      markdown,
      html: wrapInDocs(
        folder,
        markdown,
        renderPage(text, createBlocks(text, 'html')).replaceAll(
          `href="${HOME_URL}`,
          'href="/plutot/'
        )
      )
    }
  })
}

const createPackagesPage = (): Page => {
  const folder = 'packages/'

  return {
    folder,
    title: 'Find a replacement for an npm package | plutot',
    description: `${COUNT} npm packages that are abandoned, renamed or built into the platform, each with its replacement, a reason and a source.`,
    markdown: PACKAGES.markdown,
    html: wrapInDocs(
      folder,
      `See ${HOME_URL}packages/index.md`,
      fill(readWebsite('pages/packages.html'), PACKAGES.parts)
    )
  }
}

const docsPages = [...createDocsPages(), createPackagesPage()]
const guide = fill(readWebsite('llms.txt'), {
  pages: docsPages
    .map(({ folder, title, description }) => {
      return `- [${title.replace(' | plutot', '')}](${HOME_URL}${folder}index.md): ${description}`
    })
    .join('\n')
})
const home: Page = {
  folder: '',
  title: 'plutot: decide which packages get installed',
  description:
    'A guardrail for your AI agents and your team: add a package that you refused, and the install fails and names the one to use instead. With npm, pnpm, Bun and aube.',
  markdown: guide,
  html: fill(readWebsite('pages/home.html'), {
    copyPrompt: printCopyButton(PROMPT, 'Copy the audit prompt', 'main'),
    count: COUNT,
    heroCommand: printHeroCommand(),
    closingCommand: printHeroCommand(),
    diff: printDiff(),
    promptAfter: printPrompts(PROMPTS_AFTER),
    promptBefore: printPrompts(PROMPTS_BEFORE),
    steps: printSteps(),
    opinionatedCount: String(Object.keys(opinionated.rules).length),
    recommendedCount: String(Object.keys(recommended.rules).length),
    session: SESSION,
    shortConfig: printCode(SHORT_CONFIG, 'ts'),
    swaps: printSwaps(EVERY_RULE),
    versions: VERSIONS,
    worksWith: printLogos({
      npm: 'npm',
      pnpm: 'pnpm',
      Bun: 'bun',
      aube: 'aube',
      ...AGENTS,
      'GitHub Actions': 'githubactions',
      'GitLab CI': 'gitlab',
      Docker: 'docker'
    })
  })
}

const HASH_LENGTH = 10

const nameByContent = (file: string, content: string) => {
  const hash = createHash('sha256').update(content).digest('hex')

  return `/plutot/${file}?v=${hash.slice(0, HASH_LENGTH)}`
}

const ASSETS = `<link rel="stylesheet" href="${nameByContent('style.css', STYLE)}" />
<script type="module" src="${nameByContent('page.js', SCRIPT)}"></script>`

rmSync(OUT, { recursive: true, force: true })

for (const { folder, title, description, html, markdown } of [
  home,
  ...docsPages
]) {
  write(
    `${folder}index.html`,
    fill(readWebsite('pages/layout.html'), {
      assets: ASSETS,
      content: html,
      look: folder === '' ? 'home' : 'inside',
      accent: readAccent(folder),
      github: readLogo('github'),
      description: escapeHtml(description),
      title: escapeHtml(title),
      url: `${HOME_URL}${folder}`
    })
  )
  write(`${folder}index.md`, markdown)
  write(`${folder}index.txt`, markdown)
}

write('llms.txt', guide)
write(
  'llms-full.txt',
  docsPages
    .map(({ markdown }) => {
      return markdown
    })
    .join('\n')
)
write('page.js', SCRIPT)
write('style.css', STYLE)

mkdirSync(join(OUT, 'viclafouch'))

for (const file of ['icon.svg', 'card.png']) {
  copyFileSync(join(WEBSITE, 'assets', file), join(OUT, file))
}

for (const file of ['recommended.json', 'viclafouch/opinionated.json']) {
  copyFileSync(join(ROOT, 'rules', file), join(OUT, file))
}

for (const [file, url] of Object.entries(FONT_FILES)) {
  copyFileSync(fileURLToPath(url), join(OUT, file))
}

checkLinks({ root: ROOT, out: OUT })
