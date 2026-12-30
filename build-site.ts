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
import { checkLinks } from './check-links.ts'
import recommended from './recommended.json' with { type: 'json' }
import { DOCS, printSidebar, readAccent } from './site/docs.ts'
import { FONT_FILES } from './site/fonts.ts'
import { printDiff, printHolds, printSteps } from './site/home.ts'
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
import { printTerminal } from './site/terminal.ts'
import type { Rule } from './src/config.ts'
import { printNeeds } from './src/needs.ts'
import opinionated from './viclafouch/opinionated.json' with { type: 'json' }

type Entry = { list: string; name: string; rule: Rule }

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
const FAMOUS = new Set([
  '@testing-library/react',
  'axios',
  'chalk',
  'classnames',
  'date-fns',
  'dotenv',
  'eslint',
  'express',
  'framer-motion',
  'jest',
  'jsdom',
  'jsonwebtoken',
  'lodash',
  'moment',
  'next-auth',
  'nodemon',
  'prettier',
  'react-textarea-autosize',
  'swiper',
  'tsx',
  'uuid',
  'xlsx'
])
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

const listEntries = (list: string, rules: Readonly<Record<string, Rule>>) => {
  return Object.entries(rules).map(([name, rule]): Entry => {
    return { list, name, rule }
  })
}

const entries = [
  ...listEntries('recommended', recommended.rules),
  ...listEntries('viclafouch/opinionated', opinionated.rules)
].toSorted((first, second) => {
  return first.name.localeCompare(second.name, 'en')
})
const COUNT = String(
  new Set(
    entries.map(({ name }) => {
      return name
    })
  ).size
)

const createId = ({ list, name }: Entry) => {
  const isSecond =
    list !== 'recommended' && Object.hasOwn(recommended.rules, name)

  return isSecond ? `${name}--opinion` : name
}

const describeUntil = ({ needs, otherwise }: Rule) => {
  if (needs === undefined) {
    return ''
  }

  const before =
    otherwise === undefined ? 'plutot lets it in' : `take ${otherwise}`

  return `It needs ${printNeeds(needs)}. Until then, ${before}.`
}

const describeKind = ({ list }: Entry) => {
  return list === 'recommended'
    ? ''
    : 'An opinion of viclafouch, off by default.'
}

const printEntry = (entry: Entry) => {
  const { name, rule } = entry
  const id = createId(entry)
  const { use = '', why = '', source = '' } = rule
  const more = [describeUntil(rule), describeKind(entry)].join(' ').trim()

  return `<li id="${escapeHtml(id)}" data-name="${escapeHtml(name.toLowerCase())}"${FAMOUS.has(name) ? ' data-famous' : ''}>
<h2><a href="#${encodeURIComponent(id)}">${escapeHtml(name)}</a></h2>
<p class="use">${escapeHtml(use)}</p>${rule.builtIn ? '\n<p class="native">Built in: nothing to install</p>' : ''}
<p>${escapeHtml(why)} <a href="${escapeHtml(source)}">Source</a></p>
${more === '' ? '' : `<p class="more">${escapeHtml(more)}</p>`}</li>`
}

const printEntryInMarkdown = (entry: Entry) => {
  const { use, why, source } = entry.rule
  const more = [why, describeUntil(entry.rule), describeKind(entry)]

  return `- Instead of \`${entry.name}\`: ${use}. ${more.filter(Boolean).join(' ')} [Source](${source})`
}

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
  const markdown = `# Find a package\n\nplutot knows ${COUNT} packages. Each line gives the package, what to use instead, a reason and a source.\n\n${entries.map(printEntryInMarkdown).join('\n')}\n`

  return {
    folder,
    title: 'Find a package, and what to use instead | plutot',
    description: `${COUNT} npm packages that are abandoned, renamed or built into the platform, each with its replacement, a reason and a source.`,
    markdown,
    html: wrapInDocs(
      folder,
      `See ${HOME_URL}packages/index.md`,
      fill(readSite('pages/packages.html'), {
        count: COUNT,
        rules: entries.map(printEntry).join('\n')
      })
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
  title: 'plutot: decide which packages your AI can install',
  description:
    'Write the rule once. When your AI adds a package that you refused, the install fails and names the one to use instead. With npm, pnpm, Bun and aube.',
  markdown: guide,
  html: fill(readSite('pages/home.html'), {
    copyPrompt: printCopyButton(PROMPT, 'Copy the audit prompt', 'main'),
    count: COUNT,
    heroCommand: printHeroCommand(),
    closingCommand: printHeroCommand(),
    holds: printHolds(),
    diff: printDiff(),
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
