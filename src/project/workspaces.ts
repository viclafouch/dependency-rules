import { existsSync, globSync, readFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import {
  matchIsRecord,
  parseTolerantly,
  readManifest,
  readVersion
} from './manifest.ts'

type Content = Readonly<Record<string, unknown>>

const PNPM_FILE = 'pnpm-workspace.yaml'
export const YAML_FILES = [
  PNPM_FILE,
  'aube-workspace.yaml'
] as const satisfies readonly string[]
const HAS_INCLUDE = /^["']?include\b/mu
const LOCAL_FILE = /^\.{1,2}\//u

export type YamlFile = { path: string; text: string }

const readTexts = (value: unknown) => {
  return Array.isArray(value)
    ? value.filter((item) => {
        return typeof item === 'string'
      })
    : []
}

const parseYaml = async (text: string): Promise<Content> => {
  const { parse } = await import('yaml')
  const content: unknown = parse(text)

  return matchIsRecord(content) ? content : {}
}

export const listIncluded = async (files: readonly YamlFile[]) => {
  const text = files.find(({ path }) => {
    return path === PNPM_FILE
  })?.text

  if (text === undefined || !HAS_INCLUDE.test(text)) {
    return []
  }

  const { include } = await parseYaml(text).catch((): Content => {
    return {}
  })

  return Object.keys(matchIsRecord(include) ? include : {})
    .filter((source) => {
      return LOCAL_FILE.test(source)
    })
    .map((source) => {
      return posix.join(source)
    })
}

const movePattern = (pattern: string, folder: string) => {
  return pattern.startsWith('!')
    ? `!${posix.join(folder, pattern.slice(1))}`
    : posix.join(folder, pattern)
}

const parseYamlFile = async ({ path, text }: YamlFile): Promise<Content> => {
  const content = await parseYaml(text)
  const folder = posix.dirname(path)

  return folder === '.'
    ? content
    : {
        ...content,
        packages: readTexts(content.packages).map((pattern) => {
          return movePattern(pattern, folder)
        })
      }
}

export const createSettings = async (
  manifest: Content,
  yamlFiles: readonly YamlFile[]
): Promise<Content[]> => {
  const { workspaces } = manifest
  const ownSettings = [
    manifest,
    matchIsRecord(workspaces) ? workspaces : { packages: workspaces }
  ]

  const yamlSettings = await Promise.all(yamlFiles.map(parseYamlFile))

  return [...ownSettings, ...yamlSettings]
}

const readFiles = (projectDir: string, paths: readonly string[]) => {
  return paths.flatMap((path): YamlFile[] => {
    const file = join(projectDir, path)

    return existsSync(file) ? [{ path, text: readFileSync(file, 'utf8') }] : []
  })
}

export const readYamlFiles = async (projectDir: string) => {
  const files = readFiles(projectDir, YAML_FILES)

  return [...files, ...readFiles(projectDir, await listIncluded(files))]
}

const readSettings = async (projectDir: string) => {
  const manifestPath = join(projectDir, 'package.json')

  return createSettings(
    existsSync(manifestPath) ? readManifest(manifestPath) : {},
    await readYamlFiles(projectDir)
  )
}

const listFolders = (projectDir: string, patterns: readonly string[]) => {
  const excluded = patterns
    .filter((pattern) => {
      return pattern.startsWith('!')
    })
    .map((pattern) => {
      return `${pattern.slice(1).replace(/\/$/u, '')}/package.json`
    })
  const included = patterns
    .filter((pattern) => {
      return !pattern.startsWith('!')
    })
    .map((pattern) => {
      return `${pattern.replace(/\/$/u, '')}/package.json`
    })

  return globSync(['package.json', ...included], {
    cwd: projectDir,
    exclude: ['**/node_modules/**', ...excluded]
  }).map((path) => {
    return dirname(path).replaceAll('\\', '/')
  })
}

const readCatalog = (catalog: unknown) => {
  if (!matchIsRecord(catalog)) {
    return {}
  }

  return matchIsRecord(catalog.entries) ? catalog.entries : catalog
}

const listCatalogLines = ({ catalog, catalogs }: Content) => {
  return [
    ['default', catalog] as const,
    ...Object.entries(matchIsRecord(catalogs) ? catalogs : {})
  ].flatMap(([catalogName, content]) => {
    return Object.entries(readCatalog(content)).map(([name, version]) => {
      return { catalogName, name, version }
    })
  })
}

export const createCatalogReader = (settings: readonly Content[]) => {
  const catalogs = new Map(
    settings.flatMap(listCatalogLines).map(({ catalogName, name, version }) => {
      return [
        `${catalogName}>${name}`,
        readVersion(matchIsRecord(version) ? version.specifier : version)
      ]
    })
  )

  return (name: string, catalogName: string) => {
    return catalogs.get(`${catalogName}>${name}`) ?? ''
  }
}

export const matchHasInCatalog = async (yamlText: string, name: string) => {
  return listCatalogLines(await parseYaml(yamlText)).some((line) => {
    return line.name === name
  })
}

export const readCatalogs = async (projectDir: string) => {
  try {
    return createCatalogReader(await readSettings(projectDir))
  } catch {
    return createCatalogReader([])
  }
}

export const readWorkspaceNames = async (projectDir: string) => {
  const { folders } = await readWorkspaces(projectDir).catch(() => {
    return { folders: [] }
  })

  return folders.flatMap((folder) => {
    const { name } = parseTolerantly(
      readFileSync(join(projectDir, folder, 'package.json'), 'utf8')
    )

    return typeof name === 'string' ? [name] : []
  })
}

export const readWorkspaces = async (projectDir: string) => {
  const settings = await readSettings(projectDir)
  const patterns = settings.flatMap(({ packages }) => {
    return readTexts(packages)
  })

  return {
    folders: [...new Set(listFolders(projectDir, patterns))],
    readCatalogVersion: createCatalogReader(settings)
  }
}
