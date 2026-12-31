import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Dependency, readDependencies } from './dependencies.ts'
import { matchIsRecord } from './manifest.ts'
import { createCatalogReader } from './workspaces.ts'

const STRING_OR_TRAILING_COMMA = /("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/gu

type Content = Readonly<Record<string, unknown>>

const parseJson = async (text: string): Promise<Content> => {
  const content: unknown = JSON.parse(text)

  return matchIsRecord(content) ? content : {}
}

const parseLastDocument = async (text: string): Promise<Content> => {
  const { parseAllDocuments } = await import('yaml')
  const document = parseAllDocuments(text).at(-1)
  const content: unknown =
    document?.errors.length === 0 ? document.toJS() : null

  return matchIsRecord(content) ? content : {}
}

const LOCKFILES = [
  {
    file: 'aube-lock.yaml',
    sections: ['importers'],
    parse: parseLastDocument
  },
  {
    file: 'pnpm-lock.yaml',
    sections: ['importers', 'projects'],
    parse: parseLastDocument
  },
  {
    file: 'bun.lock',
    sections: ['workspaces'],
    parse: async (text: string) => {
      return parseJson(text.replaceAll(STRING_OR_TRAILING_COMMA, '$1'))
    }
  },
  { file: 'package-lock.json', sections: ['packages'], parse: parseJson }
] as const

type LockfileName = (typeof LOCKFILES)[number]['file']

const LOCKFILES_OF_MANAGERS = {
  aube: ['aube-lock.yaml', 'pnpm-lock.yaml', 'bun.lock', 'package-lock.json'],
  bun: ['bun.lock'],
  npm: ['package-lock.json']
} as const satisfies Record<string, readonly LockfileName[]>

export const readLockedDependencies = async (
  projectDir: string,
  manager: keyof typeof LOCKFILES_OF_MANAGERS
): Promise<Dependency[]> => {
  const files: readonly LockfileName[] = LOCKFILES_OF_MANAGERS[manager]
  const lockfile = LOCKFILES.find(({ file }) => {
    return files.includes(file) && existsSync(join(projectDir, file))
  })

  if (lockfile === undefined) {
    return []
  }

  const { file, sections, parse } = lockfile
  const content = await parse(
    readFileSync(join(projectDir, file), 'utf8')
  ).catch((): Content => {
    return {}
  })
  const { settings } = content
  const readCatalogVersion = createCatalogReader([
    content,
    matchIsRecord(settings) ? settings : {}
  ])

  return sections
    .flatMap((section) => {
      const workspaces = content[section]

      return Object.entries(matchIsRecord(workspaces) ? workspaces : {})
    })
    .flatMap(([workspace, manifest]) => {
      return matchIsRecord(manifest)
        ? readDependencies(manifest, workspace || '.', readCatalogVersion)
        : []
    })
}
