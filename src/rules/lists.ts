import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { PACKAGE_ROOT } from '#src/package-root.ts'
import { matchIsPackageName } from '#src/project/specifier.ts'
import { parseList } from './parse-config.ts'

export type LoadOptions = {
  lists?: readonly string[]
  isInstall?: boolean
  warn?: (message: string) => void
}

const CACHE_FOLDER = 'node_modules/.cache/plutot'
const FETCH_TIMEOUT_MS = 3000
const createFetchOptions = (): RequestInit => {
  return { redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
}

const RECOMMENDED = 'recommended'
const OPINIONATED = 'viclafouch/opinionated'
export const BUNDLED_LISTS: ReadonlySet<string> = new Set([
  RECOMMENDED,
  OPINIONATED
])

const LATEST_LISTS = new Map([
  [
    `${RECOMMENDED}@latest`,
    async () => {
      return fetch(
        'https://raw.githubusercontent.com/viclafouch/plutot/main/rules/recommended.json',
        createFetchOptions()
      )
    }
  ],
  [
    `${OPINIONATED}@latest`,
    async () => {
      return fetch(
        'https://raw.githubusercontent.com/viclafouch/plutot/main/rules/viclafouch/opinionated.json',
        createFetchOptions()
      )
    }
  ]
])

const keepLastAnswer = (file: string, json: string, projectDir: string) => {
  if (!existsSync(join(projectDir, 'node_modules'))) {
    return
  }

  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, json)
  } catch {
    console.warn(`plutot cannot write ${file}`)
  }
}

const readBundledList = (name: string) => {
  const file = join(PACKAGE_ROOT, `rules/${name}.json`)

  return parseList(readFileSync(file, 'utf8'), name)
}

const readLastAnswer = (file: string, name: string) => {
  try {
    return parseList(readFileSync(file, 'utf8'), name)
  } catch {
    return null
  }
}

const readLatestList = async (
  name: string,
  fetchList: () => Promise<Response>,
  projectDir: string
) => {
  const lastAnswerFile = join(projectDir, CACHE_FOLDER, `${name}.json`)

  try {
    const response = await fetchList()

    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status}`)
    }

    const json = await response.text()
    const list = parseList(json, name)
    keepLastAnswer(lastAnswerFile, json, projectDir)

    return list
  } catch {
    return (
      readLastAnswer(lastAnswerFile, name) ??
      readBundledList(name.replace('@latest', ''))
    )
  }
}

const matchIsInstalled = (name: string, require: NodeJS.Require) => {
  return (require.resolve.paths(name) ?? []).some((folder) => {
    return existsSync(join(folder, name))
  })
}

const findInstalledList = (name: string, projectDir: string) => {
  const require = createRequire(join(projectDir, 'package.json'))

  try {
    return require.resolve(name)
  } catch (error) {
    if (matchIsInstalled(name, require)) {
      throw new Error(
        `plutot cannot read the list "${name}": the "exports" of this package must name a JSON file`,
        { cause: error }
      )
    }

    return null
  }
}

const readInstalledList = (
  name: string,
  projectDir: string,
  { isInstall = false, warn = console.warn }: LoadOptions
) => {
  const file = findInstalledList(name, projectDir)

  if (file !== null) {
    return parseList(readFileSync(file, 'utf8'), name)
  }

  if (!isInstall) {
    throw new Error(
      `plutot cannot find the list "${name}". Add this package to the dev dependencies of the project, and install it.`
    )
  }

  warn(
    `plutot did not follow "${name}": this package is not installed. Run \`plutot check\` after this install.`
  )

  return { lists: [], rules: [] }
}

export const readList = async (
  name: string,
  projectDir: string,
  options: LoadOptions
) => {
  if (BUNDLED_LISTS.has(name)) {
    return readBundledList(name)
  }

  const fetchList = LATEST_LISTS.get(name)

  if (fetchList !== undefined) {
    return readLatestList(name, fetchList, projectDir)
  }

  if (!matchIsPackageName(name)) {
    throw new Error(
      `plutot cannot extend "${name}": use 'recommended', or the name of a package that holds your list, such as '@acme/plutot-config'`
    )
  }

  return readInstalledList(name, projectDir, options)
}
