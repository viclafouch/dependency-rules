import { existsSync, globSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'

const HOME_URL = 'https://viclafouch.github.io/plutot/'
const FILE_URL =
  /^https:\/\/(?:github\.com\/viclafouch\/plutot\/blob|raw\.githubusercontent\.com\/viclafouch\/plutot)\/main\//u
const LINKS_OF_PAGE = /<a\s[^>]*?href="(?<url>[^"]+)"/gu
const LINKS_OF_TEXT = /\]\((?<url>[^)\s]+)\)/gu

type Folders = { root: string; out: string }

const listLinks = (file: string, text: string) => {
  const pattern = file.endsWith('.html') ? LINKS_OF_PAGE : LINKS_OF_TEXT

  return [...text.matchAll(pattern)].map(({ groups }) => {
    return groups?.url ?? ''
  })
}

const findFile = (url: string, from: string, { root, out }: Folders) => {
  if (FILE_URL.test(url)) {
    return join(root, url.replace(FILE_URL, ''))
  }

  const path = url.replace(HOME_URL, '/plutot/')

  if (/^[a-z]+:/u.test(path)) {
    return null
  }

  const page = path.startsWith('/plutot/')
    ? path.slice('/plutot/'.length)
    : posix.join(posix.dirname(from), path)

  return join(
    out,
    page === '' || page.endsWith('/') ? `${page}index.html` : page
  )
}

const matchIsDead = (link: string, from: string, folders: Folders) => {
  const [url = '', anchor = ''] = link.replaceAll('&amp;', '&').split('#')
  const file =
    url === '' ? join(folders.out, from) : findFile(url, from, folders)

  if (file === null) {
    return false
  }

  return (
    !existsSync(file) ||
    (anchor !== '' &&
      file.endsWith('.html') &&
      !readFileSync(file, 'utf8').includes(
        `id="${decodeURIComponent(anchor)}"`
      ))
  )
}

export const checkLinks = (folders: Folders) => {
  const dead = globSync('**/*.{html,md,txt}', { cwd: folders.out }).flatMap(
    (from) => {
      const text = readFileSync(join(folders.out, from), 'utf8')

      return listLinks(from, text)
        .filter((link) => {
          return matchIsDead(link, from, folders)
        })
        .map((link) => {
          return `${from} links to ${link}, and nothing is there`
        })
    }
  )

  if (dead.length > 0) {
    throw new Error([...new Set(dead)].join('\n'))
  }
}
