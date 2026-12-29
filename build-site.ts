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
import { LANES, PAIRS } from './site/boxes.ts'
import { FONT_FILES } from './site/fonts.ts'
import { escapeHtml, fill, renderPage } from './site/html.ts'
import { printLogos, readLogo } from './site/logos.ts'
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
const AGENTS = [
  'Claude Code',
  'Codex',
  'Cursor',
  'Copilot',
  'Gemini CLI'
] as const
const RUNNERS = {
  npm: 'npx',
  pnpm: 'pnpm dlx',
  Bun: 'bunx',
  aube: 'aubx'
} as const
const MANAGERS = ['npm', 'pnpm', 'Bun', 'aube'] as const
const DOCS = [
  {
    folder: 'docs/',
    file: 'start.md',
    name: 'Get started',
    description:
      'Look at your project first, then set plutot up in one command.'
  },
  {
    folder: 'docs/rules/',
    file: 'rules.md',
    name: 'Write your rules',
    description: 'Refuse a package, keep it in one folder, or lift a rule.'
  },
  {
    folder: 'docs/ci/',
    file: 'ci.md',
    name: 'Check pull requests',
    description: 'Fail a pull request that adds a refused package.'
  },
  {
    folder: 'docs/questions/',
    file: 'questions.md',
    name: 'Questions',
    description: 'Safety, versions, Docker, and why it is not in Rust.'
  },
  {
    folder: 'docs/agents/',
    file: 'agents.md',
    name: 'Prompt and skill',
    description: 'A prompt to copy, a skill to install, and pages in Markdown.'
  }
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
  const rows = MANAGERS.map((name) => {
    return `<li>${readLogo(name)}<span>${name}</span><code>${RUNNERS[name]} plutot ${command}</code></li>`
  })

  return `<ul class="commands" role="list">${rows.join('')}</ul>`
}

const printCommandsInMarkdown = (command: string) => {
  return MANAGERS.map((name) => {
    return `- ${name}: \`${RUNNERS[name]} plutot ${command}\``
  }).join('\n')
}

const printCopyButton = (text: string, label: string, name = '') => {
  return `<button type="button" class="${name}" data-copy="${escapeHtml(text)}" hidden>${label}</button>`
}

const BLOCKS = {
  'commands:check': printCommands('check'),
  'commands:init': printCommands('init'),
  config: `<pre tabindex="0" aria-label="A config"><code>${escapeHtml(CONFIG)}</code></pre>`,
  prompt: `<pre class="wrap" tabindex="0" aria-label="The prompt">${escapeHtml(PROMPT)}</pre>${printCopyButton(PROMPT, 'Copy the audit prompt')}`,
  refusal: `<pre class="wrap" tabindex="0" aria-label="A refusal">${escapeHtml(
    REFUSAL
  )
    .replace(/^✗ .*$/mu, '<b>$&</b>')
    .replace(/Use instead: .*$/mu, '<strong>$&</strong>')}</pre>`
}
const BLOCKS_IN_MARKDOWN = {
  'commands:check': printCommandsInMarkdown('check'),
  'commands:init': printCommandsInMarkdown('init'),
  config: `\`\`\`ts\n${CONFIG}\n\`\`\``,
  prompt: `\`\`\`text\n${PROMPT}\n\`\`\``,
  refusal: `\`\`\`text\n${REFUSAL}\n\`\`\``
}

const printLink = (current: string, folder: string, name: string) => {
  const isCurrent = current === folder

  return `<li><a href="/plutot/${folder}"${isCurrent ? ' aria-current="page"' : ''}>${name}</a></li>`
}

const printSidebar = (current: string) => {
  const [agents, ...others] = DOCS.toReversed()
  const links = others.toReversed().map(({ folder, name }) => {
    return printLink(current, folder, name)
  })

  return `<nav class="sidebar" aria-label="Documentation">
<h2>Docs</h2>
<ul role="list">${links.join('')}${printLink(current, 'packages/', 'Find a package')}</ul>
<h2>For agents</h2>
<ul role="list">${agents === undefined ? '' : printLink(current, agents.folder, agents.name)}<li><a href="/plutot/llms.txt">llms.txt</a></li><li><a href="/plutot/recommended.json">Rules in JSON</a></li></ul>
</nav>`
}

const wrapInDocs = (folder: string, markdown: string, content: string) => {
  return `<div class="docs">
${printSidebar(folder)}
<main class="sheet">
<div class="page-tools">${printCopyButton(markdown, 'Copy page', 'quiet')}<a href="index.md">View as Markdown</a></div>
${content}
</main>
</div>`
}

const createDocsPages = () => {
  return DOCS.map(({ folder, file, name, description }): Page => {
    const text = readSite(`docs/${file}`)
    const markdown = fill(text, BLOCKS_IN_MARKDOWN)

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
  title: 'plutot: old packages stop here',
  description:
    'Your AI picks packages from memory, and many are out of date. plutot refuses them during the install, and names a better one. With npm, pnpm, Bun and aube.',
  markdown: guide,
  html: fill(readSite('pages/home.html'), {
    agents: printLogos(AGENTS),
    copyPrompt: printCopyButton(PROMPT, 'Copy the audit prompt'),
    count: COUNT,
    lanes: LANES,
    managers: printLogos(MANAGERS),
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
