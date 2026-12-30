import { existsSync, globSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { matchIsRecord, readManifest, readVersion } from './manifest.ts'

type Content = Readonly<Record<string, unknown>>

export const YAML_FILES = [
  'pnpm-workspace.yaml',
  'aube-workspace.yaml'
] as const satisfies readonly string[]

const readTexts = (value: unknown) => {
  return Array.isArray(value)
    ? value.filter((item) => {
        return typeof item === 'string'
      })
    : []
}

export const parseYaml = async (text: string): Promise<Content> => {
  const { parse } = await import('yaml')
  const content: unknown = parse(text)

  return matchIsRecord(content) ? content : {}
}

export const createSettings = async (
  manifest: Content,
  yamlTexts: readonly string[]
): Promise<Content[]> => {
  const { workspaces } = manifest
  const ownSettings = [
    manifest,
    matchIsRecord(workspaces) ? workspaces : { packages: workspaces }
  ]

  const yamlSettings = await Promise.all(yamlTexts.map(parseYaml))

  return [...ownSettings, ...yamlSettings]
}

const readSettings = async (projectDir: string) => {
  const manifestPath = join(projectDir, 'package.json')

  return createSettings(
    existsSync(manifestPath) ? readManifest(manifestPath) : {},
    YAML_FILES.map((file) => {
      return join(projectDir, file)
    })
      .filter((path) => {
        return existsSync(path)
      })
      .map((path) => {
        return readFileSync(path, 'utf8')
      })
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
  const { folders } = await readWorkspaces(projectDir)

  return folders.flatMap((folder) => {
    const { name } = readManifest(join(projectDir, folder, 'package.json'))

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
