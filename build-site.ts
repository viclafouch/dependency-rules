import { createHash } from 'node:crypto'
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  AUDIT,
  colorLog,
  EVERY_RULE,
  REFUSAL,
  SESSION,
  VERSIONS
} from './build-logs.ts'
import { COUNT, PACKAGES } from './build-packages.ts'
import { checkLinks } from './check-links.ts'
import recommended from './recommended.json' with { type: 'json' }
import { DOCS, printSidebar, readAccent } from './site/docs.ts'
import { FONT_FILES } from './site/fonts.ts'
import {
  printDiff,
  printSteps,
  PROMPTS_AFTER,
  PROMPTS_BEFORE
} from './site/home.ts'
import {
  escapeHtml,
  fill,
  printCode,
  printContents,
  printCopyButton,
  renderPage
} from './site/html.ts'
import { dropLogos, printLogos, readLogo } from './site/logos.ts'
import {
  printCommand,
  printCommandInMarkdown,
  printHeroCommand
} from './site/managers.ts'
import { printSwaps, SHORT_SWAPS } from './site/swaps.ts'
import { printPrompts, printTerminal } from './site/terminal.ts'
import opinionated from './viclafouch/opinionated.json' with { type: 'json' }

type Page = {
  folder: string
  title: string
  description: string
  html: string
  markdown: string
}

const ROOT = import.meta.dirname
const SITE = join(ROOT, 'site')
const OUT = join(SITE, 'dist')
const HOME_URL = 'https://viclafouch.github.io/plutot/'
const AGENTS = {
  'Claude Code': 'claudecode',
  Codex: 'codex',
  Cursor: 'cursor',
  Copilot: 'copilot',
  'Gemini CLI': 'gemini'
} as const
const readSite = (file: string) => {
  return readFileSync(join(SITE, file), 'utf8')
}

const write = (file: string, content: string) => {
  const path = join(OUT, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

const PROMPT = readSite('prompt.txt').trim()
const CONFIG = readSite('config.txt').trim()
const SHORT_CONFIG = readSite('config-short.txt').trim()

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
    const text = readSite(`docs/${file}`)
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
      fill(readSite('pages/packages.html'), PACKAGES.parts)
    )
  }
}

const docsPages = [...createDocsPages(), createPackagesPage()]
const guide = fill(readSite('llms.txt'), {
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
  html: fill(readSite('pages/home.html'), {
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

const SCRIPT = stripTypeScriptTypes(
  readFileSync(new URL('site/page.ts', import.meta.url), 'utf8')
)
const HASH_LENGTH = 10

const nameByContent = (file: string, content: string) => {
  const hash = createHash('sha256').update(content).digest('hex')

  return `/plutot/${file}?v=${hash.slice(0, HASH_LENGTH)}`
}

const ASSETS = `<link rel="stylesheet" href="${nameByContent('style.css', readSite('style.css'))}" />
<script type="module" src="${nameByContent('page.js', SCRIPT)}"></script>`

rmSync(OUT, { recursive: true, force: true })

for (const { folder, title, description, html, markdown } of [
  home,
  ...docsPages
]) {
  write(
    `${folder}index.html`,
    fill(readSite('layout.html'), {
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

mkdirSync(join(OUT, 'viclafouch'))

for (const file of [
  'site/style.css',
  'site/icon.svg',
  'site/card.png',
  'recommended.json',
  'viclafouch/opinionated.json'
]) {
  copyFileSync(join(ROOT, file), join(OUT, file.replace(/^site\//u, '')))
}

for (const [file, url] of Object.entries(FONT_FILES)) {
  copyFileSync(fileURLToPath(url), join(OUT, file))
}

checkLinks({ root: ROOT, out: OUT })
