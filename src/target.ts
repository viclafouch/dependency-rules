import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import browserslist from 'browserslist'
import { readDependencies } from './dependencies.ts'
import { matchIsRecord, readManifest } from './manifest.ts'
import {
  BROWSER_LABELS,
  BROWSER_NAMES,
  type BrowserName,
  type BrowserVersions,
  type ReadTarget,
  type Target
} from './needs.ts'
import {
  compareVersions,
  OLDEST_VERSION,
  parseVersion,
  printVersion,
  readOldestVersion,
  type Version
} from './version.ts'

export type AskedTarget = { node?: string; browsers?: string }

type Queries = string | readonly string[]

type Browserslist = (queries: Queries, options: object) => string[]

const NODE_FILES = [
  '.nvmrc',
  '.node-version'
] as const satisfies readonly string[]
const LTS_NAMES = new Map([
  ['argon', '4'],
  ['boron', '6'],
  ['carbon', '8'],
  ['dubnium', '10'],
  ['erbium', '12'],
  ['fermium', '14'],
  ['gallium', '16'],
  ['hydrogen', '18'],
  ['iron', '20'],
  ['jod', '22'],
  ['krypton', '24'],
  ['lithium', '26']
])
const PNPM_HOISTED_PACKAGES = 'node_modules/.pnpm/node_modules/package.json'
const DEFAULT_BROWSERS = 'baseline widely available'
const UNKNOWN_BROWSERS: BrowserVersions = new Map(
  BROWSER_NAMES.map((name) => {
    return [name, OLDEST_VERSION]
  })
)
const FAMILIES = new Map<string, readonly BrowserName[]>([
  ['chrome', ['chrome']],
  ['and_chr', ['chrome']],
  ['edge', ['chrome']],
  ['firefox', ['firefox']],
  ['and_ff', ['firefox']],
  ['safari', ['safari']],
  ['ios_saf', ['safari']],
  ['ie', BROWSER_NAMES]
])

const readFolderManifest = (folder: string) => {
  const path = join(folder, 'package.json')

  return existsSync(path) ? readManifest(path) : {}
}

const readNodeFile = (path: string) => {
  const text = readFileSync(path, 'utf8').replaceAll(/#.*/gu, '').trim()
  const [, name = ''] = /^lts\/(\w+)$/iu.exec(text) ?? []

  return LTS_NAMES.get(name.toLowerCase()) ?? text
}

const listNodeRanges = (folder: string) => {
  const { engines, devEngines } = readFolderManifest(folder)
  const runtimes = matchIsRecord(devEngines) ? [devEngines.runtime].flat() : []

  return [
    matchIsRecord(engines) ? engines.node : undefined,
    ...runtimes.map((runtime) => {
      return matchIsRecord(runtime) && runtime.name === 'node'
        ? runtime.version
        : undefined
    }),
    ...NODE_FILES.map((file) => {
      const path = join(folder, file)

      return existsSync(path) ? readNodeFile(path) : undefined
    })
  ].filter((range) => {
    return typeof range === 'string'
  })
}

const printNode = (version: Version) => {
  return `Node.js ${printVersion(version)}`
}

const readNode = (folders: readonly string[], asked: string | undefined) => {
  if (asked !== undefined) {
    const version = readOldestVersion(asked)

    if (version === null) {
      throw new Error(`plutot cannot read the Node.js "${asked}"`)
    }

    return { node: version, label: printNode(version) }
  }

  const declared = folders
    .flatMap(listNodeRanges)
    .map(readOldestVersion)
    .find((version) => {
      return version !== null
    })

  if (declared !== undefined) {
    return { node: declared, label: printNode(declared) }
  }

  const running = readOldestVersion(process.versions.node) ?? OLDEST_VERSION

  return {
    node: running,
    label: `${printNode(running)} (the one that runs here, since there is no \`engines.node\`)`
  }
}

const keepOldest = (lines: readonly string[]): BrowserVersions => {
  const versions = lines.flatMap((line) => {
    const [name = '', text = ''] = line.split(' ')
    const version =
      name === 'ie'
        ? OLDEST_VERSION
        : (parseVersion(text, Infinity) ?? undefined)

    return version === undefined
      ? []
      : (FAMILIES.get(name) ?? []).map((family) => {
          return { family, version }
        })
  })

  return new Map(
    versions
      .toSorted((first, second) => {
        return compareVersions(second.version, first.version)
      })
      .map(({ family, version }) => {
        return [family, version]
      })
  )
}

const matchIsBrowserslist = (value: unknown): value is Browserslist => {
  return typeof value === 'function'
}

const listInstalledBrowserslists = (folders: readonly string[]) => {
  return folders
    .flatMap((folder) => {
      return [join(folder, 'package.json'), join(folder, PNPM_HOISTED_PACKAGES)]
    })
    .flatMap((parent) => {
      try {
        const installed: unknown = createRequire(parent)('browserslist')

        return matchIsBrowserslist(installed) ? [installed] : []
      } catch {
        return []
      }
    })
}

const matchCanNameExplorer = (queries: Queries) => {
  return [queries].flat().some((query) => {
    return /\b(?:explorer|extends|ie)\b/iu.test(query)
  })
}

const runQueries = (queries: Queries, folders: readonly string[]) => {
  const hasExplorer = matchCanNameExplorer(queries)
  const options = {
    path: folders[0],
    ignoreUnknownVersions: true,
    mobileToDesktop: true
  }
  const run = (resolve: Browserslist) => {
    try {
      const lines = resolve(queries, options).filter((line) => {
        return hasExplorer || !line.startsWith('ie ')
      })

      return { browsers: keepOldest(lines), error: null }
    } catch (error) {
      return { browsers: null, error }
    }
  }
  const answer = run(browserslist)

  if (answer.browsers !== null) {
    return answer
  }

  return (
    listInstalledBrowserslists(folders)
      .map(run)
      .find(({ browsers }) => {
        return browsers !== null
      }) ?? answer
  )
}

const printBrowsers = (browsers: BrowserVersions) => {
  if (browsers.get('chrome') === OLDEST_VERSION) {
    return 'Internet Explorer'
  }

  return BROWSER_NAMES.flatMap((name) => {
    const version = browsers.get(name)

    return version === undefined
      ? []
      : [`${BROWSER_LABELS[name]} ${printVersion(version)}`]
  }).join(', ')
}

const readAskedBrowsers = (asked: string, folders: readonly string[]) => {
  const { browsers, error } = runQueries(asked, folders)

  if (browsers === null || browsers.size === 0) {
    throw new Error(
      `plutot cannot read the browsers "${asked}". Write a query of browserslist, such as "chrome 120, safari 17.2", "last 2 years" or "baseline 2024". The usage in a country and "supports" need browserslist in the project.`,
      { cause: error }
    )
  }

  return { browsers, label: printBrowsers(browsers) }
}

const readDeclaredQueries = (path: string) => {
  const forProduction = browserslist.loadConfig({ path, env: 'production' })

  if (forProduction !== undefined && forProduction.length > 0) {
    return forProduction
  }

  const config = browserslist.findConfig(path)

  if (config === undefined) {
    return null
  }

  return Object.values(config).flatMap((section) => {
    return section ?? []
  })
}

const readDeclaredBrowsers = (folders: readonly string[]) => {
  try {
    const queries = readDeclaredQueries(folders[0] ?? '.')

    return queries === null
      ? null
      : (runQueries(queries, folders).browsers ?? new Map())
  } catch {
    return new Map()
  }
}

const matchIsReactNative = (folder: string) => {
  return readDependencies(readFolderManifest(folder), folder).some(
    ({ alias, name }) => {
      return alias === 'react-native' || name === 'react-native'
    }
  )
}

const readBrowsers = (folders: readonly string[]) => {
  if (folders.slice(0, 1).some(matchIsReactNative)) {
    return {
      browsers: UNKNOWN_BROWSERS,
      label: 'React Native (no browser, so a rule that needs one waits)'
    }
  }

  const declared = readDeclaredBrowsers(folders)
  const browsers =
    declared ?? runQueries(DEFAULT_BROWSERS, folders).browsers ?? new Map()

  if (browsers.size === 0) {
    return {
      browsers: UNKNOWN_BROWSERS,
      label:
        'unknown browsers (it cannot read the browserslist here, so it advises nothing that depends on them)'
    }
  }

  return {
    browsers,
    label:
      declared === null
        ? `${printBrowsers(browsers)} (${DEFAULT_BROWSERS}, since there is no browserslist)`
        : printBrowsers(browsers)
  }
}

export const createTargetReader = (
  projectDir: string,
  asked: AskedTarget = {}
): ReadTarget => {
  const targets = new Map<string, Target>()

  return (workspace) => {
    const known = targets.get(workspace)

    if (known !== undefined) {
      return known
    }

    const folders = [...new Set([join(projectDir, workspace), projectDir])]
    const { node, label: nodeLabel } = readNode(folders, asked.node)
    const { browsers, label } =
      asked.browsers === undefined
        ? readBrowsers(folders)
        : readAskedBrowsers(asked.browsers, folders)
    const target = {
      node,
      browsers,
      label: `${nodeLabel}, ${label}`
    }
    targets.set(workspace, target)

    return target
  }
}
