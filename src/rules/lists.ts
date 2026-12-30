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
const RECOMMENDED_FILE = join(PACKAGE_ROOT, 'rules/recommended.json')
const LATEST_RECOMMENDED =
  'https://raw.githubusercontent.com/viclafouch/plutot/main/rules/recommended.json'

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

const readBundled = () => {
  return parseList(readFileSync(RECOMMENDED_FILE, 'utf8'), RECOMMENDED)
}

const readLastAnswer = (file: string) => {
  try {
    return parseList(readFileSync(file, 'utf8'), RECOMMENDED)
  } catch {
    return null
  }
}

const readLatest = async (projectDir: string) => {
  const lastAnswerFile = join(projectDir, CACHE_FOLDER, 'recommended.json')

  try {
    const response = await fetch(LATEST_RECOMMENDED, createFetchOptions())

    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status}`)
    }

    const json = await response.text()
    const list = parseList(json, RECOMMENDED)
    keepLastAnswer(lastAnswerFile, json, projectDir)

    return list
  } catch {
    return readLastAnswer(lastAnswerFile) ?? readBundled()
  }
}

export const readRecommended = async (
  choice: boolean | 'latest',
  projectDir: string
) => {
  if (choice === 'latest') {
    return readLatest(projectDir)
  }

  return choice ? readBundled() : []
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

  return []
}

export const readList = (
  name: string,
  projectDir: string,
  options: LoadOptions
) => {
  if (name === RECOMMENDED || name === `${RECOMMENDED}@latest`) {
    throw new Error(
      `plutot follows "recommended" without being asked, so "${name}" is no list to name. To download it again each time, write recommended: 'latest' in the config`
    )
  }

  if (!matchIsPackageName(name)) {
    throw new Error(
      `plutot cannot extend "${name}": name the package that holds your list, such as '@acme/plutot-config'`
    )
  }

  return readInstalledList(name, projectDir, options)
}
