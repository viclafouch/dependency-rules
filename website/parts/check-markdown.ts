import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const HOME_URL = 'https://viclafouch.github.io/plutot/'
const TITLES_OF_PAGE = /<h(?<level>[12])[^>]*>(?<title>.*?)<\/h\k<level>>/gsu
const TITLES_OF_MARKDOWN = /^#{1,2} (?<title>.+)$/gmu

export const toMarkdownFile = (folder: string) => {
  return folder === '' ? 'index.md' : folder.replace(/\/$/u, '.md')
}

const toWords = (text: string) => {
  return text
    .replaceAll(/<[^>]+>/gu, '')
    .replaceAll('&amp;', '&')
    .replaceAll(/[`*]/gu, '')
    .trim()
}

const listTitles = (text: string, pattern: RegExp) => {
  return [...text.matchAll(pattern)].map(({ groups }) => {
    return toWords(groups?.title ?? '')
  })
}

const readSheet = (page: string) => {
  return /<main class="sheet">.*?<\/main>/su.exec(page)?.[0] ?? ''
}

const findProblems = (folder: string, out: string) => {
  const file = toMarkdownFile(folder)
  const read = (path: string) => {
    return readFileSync(join(out, path), 'utf8')
  }

  if (!existsSync(join(out, file))) {
    return [`/${folder} has no Markdown: ${file} is missing`]
  }

  const page = read(`${folder}index.html`)
  const markdown = read(file)
  const hasLink = page.includes(
    `<link rel="alternate" type="text/markdown" href="${HOME_URL}${file}" />`
  )
  const isHome = folder === ''
  const isInGuide = isHome || read('llms.txt').includes(`${HOME_URL}${file}`)
  const isInFullGuide = isHome || read('llms-full.txt').includes(markdown)
  const titles = new Set(listTitles(markdown, TITLES_OF_MARKDOWN))
  const lost = folder.startsWith('docs/')
    ? listTitles(readSheet(page), TITLES_OF_PAGE).filter((title) => {
        return !titles.has(title)
      })
    : []

  return [
    ...(markdown.startsWith('# ') ? [] : [`${file} starts with no title`]),
    ...(hasLink ? [] : [`/${folder} does not name ${file} in its head`]),
    ...(isInGuide ? [] : [`llms.txt does not name ${file}`]),
    ...(isInFullGuide ? [] : [`llms-full.txt does not hold ${file}`]),
    ...lost.map((title) => {
      return `${file} lacks "${title}", which its page has`
    })
  ]
}

export const checkMarkdown = (out: string) => {
  const problems = globSync('**/index.html', { cwd: out }).flatMap((path) => {
    return findProblems(path.replace(/index\.html$/u, ''), out)
  })

  if (problems.length > 0) {
    throw new Error(problems.join('\n'))
  }
}
