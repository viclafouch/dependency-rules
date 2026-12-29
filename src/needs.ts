import { matchSatisfies, type Version } from './version.ts'

export const BROWSER_NAMES = [
  'chrome',
  'firefox',
  'safari'
] as const satisfies readonly string[]

export type BrowserName = (typeof BROWSER_NAMES)[number]

export type BrowserVersions = ReadonlyMap<BrowserName, Version>

export type Needs = {
  node?: string
  browsers?: Partial<Readonly<Record<BrowserName, string>>>
}

export type Target = {
  node: Version
  browsers: BrowserVersions
  label: string
}

export type ReadTarget = (workspace: string) => Target

export const BROWSER_LABELS = {
  chrome: 'Chrome',
  firefox: 'Firefox',
  safari: 'Safari'
} as const satisfies Record<BrowserName, string>

const LIST = new Intl.ListFormat('en-GB', { type: 'conjunction' })

export const matchHasNeeds = ({ node, browsers }: Target, needs: Needs) => {
  const hasBrowsers = BROWSER_NAMES.every((name) => {
    const version = browsers.get(name)
    const needed = needs.browsers?.[name]

    return (
      version === undefined ||
      needed === undefined ||
      matchSatisfies(version, needed)
    )
  })

  return (
    hasBrowsers &&
    (needs.node === undefined || matchSatisfies(node, needs.node))
  )
}

export const printNeeds = ({ node, browsers = {} }: Needs) => {
  return LIST.format([
    ...(node === undefined
      ? []
      : [`Node.js ${node.replaceAll(/\s*\|\|\s*/gu, ' or ')}`]),
    ...BROWSER_NAMES.flatMap((name) => {
      return browsers[name] === undefined
        ? []
        : [`${BROWSER_LABELS[name]} ${browsers[name]}`]
    })
  ])
}
