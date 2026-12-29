import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import opinionated from './opinionated.json' with { type: 'json' }
import recommended from './recommended.json' with { type: 'json' }
import { LANES, PAIRS, PHONE_PAIRS, printSwap } from './site/boxes.ts'
import { DOCS, printSidebar, readAccent } from './site/docs.ts'
import { FONT_FILES } from './site/fonts.ts'
import {
  escapeHtml,
  fill,
  printCode,
  printContents,
  printCopyButton,
  renderPage
} from './site/html.ts'
import { dropLogos, printLogos, readLogo } from './site/logos.ts'
import type { Rule } from './src/config.ts'
import { describeRefusals, judge } from './src/find-refusals.ts'
import { printNeeds } from './src/needs.ts'
import { createTargetReader } from './src/target.ts'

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
const MANAGERS = [
  { name: 'npm', logo: 'npm', runner: 'npx' },
  { name: 'pnpm', logo: 'pnpm', runner: 'pnpm dlx' },
  { name: 'Bun', logo: 'bun', runner: 'bunx' },
  { name: 'aube', logo: 'aube', runner: 'aubx' }
] as const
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

const FAMOUS = new Set(
  PAIRS.map(({ before }) => {
    return before
  })
)

const listEntries = (list: string, rules: Readonly<Record<string, Rule>>) => {
  return Object.entries(rules).map(([name, rule]): Entry => {
    return { list, name, rule }
  })
}

const entries = [
  ...listEntries('recommended', recommended.rules),
  ...listEntries('opinionated', opinionated.rules)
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

const wrongPair = PAIRS.find(({ before, after }) => {
  return !entries.some(({ name, rule }) => {
    return name === before && rule.use?.includes(after)
  })
})
if (wrongPair !== undefined) {
  throw new Error(
    `No rule replaces ${wrongPair.before} with ${wrongPair.after}: change site/lanes.json`
  )
}

const createId = ({ list, name }: Entry) => {
  const isSecond =
    list === 'opinionated' && Object.hasOwn(recommended.rules, name)

  return isSecond ? `${name}--taste` : name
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
  return list === 'opinionated' ? 'The taste of the author.' : ''
}

const printEntry = (entry: Entry) => {
  const { name, rule } = entry
  const id = createId(entry)
  const { use = '', why = '', source = '' } = rule
  const more = [describeUntil(rule), describeKind(entry)].join(' ').trim()

  return `<li id="${escapeHtml(id)}" data-name="${escapeHtml(name.toLowerCase())}"${FAMOUS.has(name) ? ' data-famous' : ''}>
<h2><a href="#${encodeURIComponent(id)}">${escapeHtml(name)}</a></h2>
<p class="use">${escapeHtml(use)}</p>
<p>${escapeHtml(why)} <a href="${escapeHtml(source)}">Source</a></p>
${more === '' ? '' : `<p class="more">${escapeHtml(more)}</p>`}</li>`
}

const printEntryInMarkdown = (entry: Entry) => {
  const { use, why, source } = entry.rule
  const more = [why, describeUntil(entry.rule), describeKind(entry)]

  return `- \`${entry.name}\`: rather ${use}. ${more.filter(Boolean).join(' ')} [Source](${source})`
}

const createRefusal = () => {
  const { refusals } = judge(
    [{ alias: 'request', name: 'request', workspace: '.', specifier: '' }],
    new Map(Object.entries(recommended.rules)),
    createTargetReader(SITE, { node: '26', browsers: 'chrome 125' })
  )

  return `$ npm install request\n\n${describeRefusals(refusals)}`
}

const REFUSAL = createRefusal()

const printCommands = (command: string) => {
  const rows = MANAGERS.map(({ name, logo, runner }) => {
    const text = `${runner} plutot ${command}`

    return `<li>${readLogo(logo)}<span>${name}</span><code>${text}</code>${printCopyButton(text, 'Copy', 'copy')}</li>`
  })

  return `<ul class="commands" role="list">${rows.join('')}</ul>`
}

const printCommandsInMarkdown = (command: string) => {
  return MANAGERS.map(({ name, runner }) => {
    return `- ${name}: \`${runner} plutot ${command}\``
  }).join('\n')
}

const BLOCKS = {
  agents: printLogos(AGENTS),
  'commands:check': printCommands('check'),
  'commands:init': printCommands('init'),
  config: printCode(CONFIG, 'ts'),
  prompt: `<pre class="wrap" tabindex="0" aria-label="The prompt">${escapeHtml(PROMPT)}</pre>${printCopyButton(PROMPT, 'Copy the audit prompt')}`,
  'swap:request:fetch': printSwap('request', 'fetch'),
  refusal: `<pre class="wrap" tabindex="0" aria-label="A refusal">${escapeHtml(
    REFUSAL
  )
    .replace(/^✗ .*$/mu, '<b>$&</b>')
    .replace(/Use instead: .*$/mu, '<strong>$&</strong>')}</pre>`
}
const BLOCKS_IN_MARKDOWN = {
  agents: Object.keys(AGENTS).join(', '),
  'commands:check': printCommandsInMarkdown('check'),
  'commands:init': printCommandsInMarkdown('init'),
  config: `\`\`\`ts\n${CONFIG}\n\`\`\``,
  prompt: `\`\`\`text\n${PROMPT}\n\`\`\``,
  'swap:request:fetch': 'For example, `request` becomes `fetch`.',
  refusal: `\`\`\`text\n${REFUSAL}\n\`\`\``
}

const wrapInDocs = (folder: string, markdown: string, content: string) => {
  return `<div class="docs">
${printSidebar(folder)}
<main class="sheet">
<p class="about"><b>plutot</b> stops your AI from installing old packages, and tells it what to use instead. <a href="/plutot/">See how</a></p>
<div class="page-tools">${printCopyButton(markdown, 'Copy page', 'quiet')}<a href="index.md">${readLogo('markdown')} View as Markdown</a></div>
${content}
</main>
${printContents(content)}
</div>`
}

const createDocsPages = () => {
  return DOCS.map(({ folder, file, name, description }): Page => {
    const text = readSite(`docs/${file}`)
    const markdown = dropLogos(fill(text, BLOCKS_IN_MARKDOWN))

    return {
      folder,
      title: `${name} | plutot`,
      description,
      markdown,
      html: wrapInDocs(folder, markdown, renderPage(text, BLOCKS))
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
  title: 'plutot: stop your AI from installing old packages',
  description:
    'Your AI learned from years of old code, so it often adds packages that nobody maintains. plutot refuses them during the install, and tells it what to use instead. With npm, pnpm, Bun and aube.',
  markdown: guide,
  html: fill(readSite('pages/home.html'), {
    agents: printLogos(AGENTS),
    copyCommand: printCopyButton('npx plutot check', 'Copy', 'copy'),
    copyPrompt: printCopyButton(PROMPT, 'Copy the audit prompt'),
    count: COUNT,
    lanes: LANES,
    phonePairs: PHONE_PAIRS,
    managers: printLogos({
      npm: 'npm',
      pnpm: 'pnpm',
      Bun: 'bun',
      aube: 'aube'
    }),
    pipelines: printLogos({
      'GitHub Actions': 'githubactions',
      'GitLab CI': 'gitlab',
      Docker: 'docker'
    }),
    sceneText: escapeHtml(
      PAIRS.map(({ before, after }) => {
        return `${before} becomes ${after}`
      }).join(', ')
    )
  })
}

rmSync(OUT, { recursive: true, force: true })

for (const { folder, title, description, html, markdown } of [
  home,
  ...docsPages
]) {
  write(
    `${folder}index.html`,
    fill(readSite('layout.html'), {
      assets:
        '<link rel="stylesheet" href="/plutot/style.css" />\n<script type="module" src="/plutot/page.js"></script>',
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
write(
  'page.js',
  stripTypeScriptTypes(
    readFileSync(new URL('site/page.ts', import.meta.url), 'utf8')
  )
)

for (const file of [
  'site/style.css',
  'site/icon.svg',
  'site/card.png',
  'recommended.json',
  'opinionated.json'
]) {
  copyFileSync(join(ROOT, file), join(OUT, basename(file)))
}

for (const [file, url] of Object.entries(FONT_FILES)) {
  copyFileSync(fileURLToPath(url), join(OUT, file))
}
