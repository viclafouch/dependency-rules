import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const LOGOS = {
  aube: new URL('logos/aube.svg', import.meta.url).href,
  Bun: new URL('logos/bun.svg', import.meta.url).href,
  npm: import.meta.resolve('simple-icons/icons/npm.svg'),
  pnpm: new URL('logos/pnpm.svg', import.meta.url).href,
  'Claude Code': import.meta
    .resolve('@lobehub/icons-static-svg/icons/claudecode-color.svg'),
  Codex: import.meta.resolve('@lobehub/icons-static-svg/icons/codex-color.svg'),
  Copilot: import.meta
    .resolve('@lobehub/icons-static-svg/icons/githubcopilot.svg'),
  Cursor: import.meta.resolve('@lobehub/icons-static-svg/icons/cursor.svg'),
  'Gemini CLI': import.meta
    .resolve('@lobehub/icons-static-svg/icons/gemini-color.svg')
} as const
const FILLS = new Map([
  ['aube', 'none'],
  ['npm', '#cb3837']
])

export const readLogo = (name: keyof typeof LOGOS) => {
  const svg = readFileSync(fileURLToPath(LOGOS[name]), 'utf8')
  const [, viewBox = '0 0 24 24'] = /viewBox="([^"]+)"/u.exec(svg) ?? []
  const shapes = svg
    .trim()
    .replace(/<title[^>]*>.*?<\/title>/u, '')
    .replace(/<desc[^>]*>.*?<\/desc>/u, '')
    .replace(/^<svg[^>]*>/u, '')

  return `<svg viewBox="${viewBox}" fill="${FILLS.get(name) ?? 'currentColor'}" aria-hidden="true">${shapes}`
}

export const printLogos = (names: readonly (keyof typeof LOGOS)[]) => {
  return names
    .map((name) => {
      return `<li>${readLogo(name)}<span>${name}</span></li>`
    })
    .join('\n')
}
