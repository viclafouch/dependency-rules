import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const FILES = {
  apple: import.meta.resolve('simple-icons/icons/apple.svg'),
  aube: new URL('logos/aube.svg', import.meta.url).href,
  biome: import.meta.resolve('simple-icons/icons/biome.svg'),
  bun: new URL('logos/bun.svg', import.meta.url).href,
  chrome: import.meta.resolve('simple-icons/icons/googlechrome.svg'),
  claudecode: import.meta
    .resolve('@lobehub/icons-static-svg/icons/claudecode-color.svg'),
  codex: import.meta.resolve('@lobehub/icons-static-svg/icons/codex-color.svg'),
  copilot: import.meta
    .resolve('@lobehub/icons-static-svg/icons/githubcopilot.svg'),
  cursor: import.meta.resolve('@lobehub/icons-static-svg/icons/cursor.svg'),
  docker: import.meta.resolve('simple-icons/icons/docker.svg'),
  eslint: import.meta.resolve('simple-icons/icons/eslint.svg'),
  firefox: import.meta.resolve('simple-icons/icons/firefoxbrowser.svg'),
  gemini: import.meta
    .resolve('@lobehub/icons-static-svg/icons/gemini-color.svg'),
  github: import.meta.resolve('simple-icons/icons/github.svg'),
  githubactions: import.meta.resolve('simple-icons/icons/githubactions.svg'),
  gitlab: import.meta.resolve('simple-icons/icons/gitlab.svg'),
  jest: import.meta.resolve('simple-icons/icons/jest.svg'),
  knip: import.meta.resolve('simple-icons/icons/knip.svg'),
  linux: import.meta.resolve('simple-icons/icons/linux.svg'),
  markdown: import.meta.resolve('simple-icons/icons/markdown.svg'),
  node: import.meta.resolve('simple-icons/icons/nodedotjs.svg'),
  npm: import.meta.resolve('simple-icons/icons/npm.svg'),
  oxlint: import.meta.resolve('simple-icons/icons/oxc.svg'),
  pnpm: new URL('logos/pnpm.svg', import.meta.url).href,
  rust: import.meta.resolve('simple-icons/icons/rust.svg'),
  safari: import.meta.resolve('simple-icons/icons/safari.svg'),
  typescript: import.meta.resolve('simple-icons/icons/typescript.svg'),
  vitest: import.meta.resolve('simple-icons/icons/vitest.svg'),
  yarn: import.meta.resolve('simple-icons/icons/yarn.svg')
} as const
const FILLS = new Map([
  ['aube', 'none'],
  ['biome', '#60a5fa'],
  ['chrome', '#4285f4'],
  ['docker', '#1d63ed'],
  ['eslint', '#8080f2'],
  ['firefox', '#ff7139'],
  ['githubactions', '#2088ff'],
  ['gitlab', '#fc6d26'],
  ['jest', '#d14a55'],
  ['knip', '#f56e0f'],
  ['linux', '#e0a800'],
  ['node', '#5fa04e'],
  ['npm', '#cb3837'],
  ['rust', '#ce422b'],
  ['safari', '#006cff'],
  ['typescript', '#3178c6'],
  ['vitest', '#729b1b'],
  ['yarn', '#2c8ebb']
])

type LogoName = keyof typeof FILES

export const readLogo = (name: LogoName) => {
  const svg = readFileSync(fileURLToPath(FILES[name]), 'utf8')
  const [, viewBox = '0 0 24 24'] = /viewBox="([^"]+)"/u.exec(svg) ?? []
  const shapes = svg
    .trim()
    .replace(/<title[^>]*>.*?<\/title>/u, '')
    .replace(/<desc[^>]*>.*?<\/desc>/u, '')
    .replace(/^<svg[^>]*>/u, '')

  return `<svg class="logo" viewBox="${viewBox}" fill="${FILLS.get(name) ?? 'currentColor'}" aria-hidden="true">${shapes}`
}

export const printLogos = (logos: Readonly<Record<string, LogoName>>) => {
  const items = Object.entries(logos).map(([label, name]) => {
    return `<li>${readLogo(name)}<span>${label}</span></li>`
  })

  return `<ul class="logos" role="list">${items.join('')}</ul>`
}

const LOGO_TOKEN = new RegExp(`:(${Object.keys(FILES).join('|')}): ?`, 'gu')

const matchIsLogo = (name: string): name is LogoName => {
  return Object.hasOwn(FILES, name)
}

export const drawLogos = (html: string) => {
  return html.replaceAll(LOGO_TOKEN, (_token, name: string) => {
    return matchIsLogo(name) ? readLogo(name) : ''
  })
}

export const dropLogos = (markdown: string) => {
  return markdown.replaceAll(LOGO_TOKEN, '')
}
