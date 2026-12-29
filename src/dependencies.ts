import { join } from 'node:path'
import { matchIsRecord, readManifest, readVersion } from './manifest.ts'
import { matchIsAddress, readAliasedName, readLockedName } from './specifier.ts'
import { readWorkspaces } from './workspaces.ts'

export type Dependency = {
  alias: string
  name: string
  workspace: string
  specifier: string
  address?: string
}

type Manifest = Readonly<Record<string, unknown>>

export type ReadCatalogVersion = (name: string, catalogName: string) => string

const SECTIONS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies'
] as const satisfies readonly string[]

const CATALOG_SPECIFIER = /^catalog:(.*)$/u

export const matchIsOptionalPeer = (
  { peerDependenciesMeta: peers, optionalPeers }: Manifest,
  alias: string
) => {
  const peer = matchIsRecord(peers) ? peers[alias] : undefined
  const isMarked = matchIsRecord(peer) && peer.optional === true

  return (
    isMarked || (Array.isArray(optionalPeers) && optionalPeers.includes(alias))
  )
}

export const readDependencies = (
  manifest: Manifest,
  workspace: string,
  readCatalogVersion?: ReadCatalogVersion
): Dependency[] => {
  const lockedSpecifiers = matchIsRecord(manifest.specifiers)
    ? manifest.specifiers
    : {}

  return SECTIONS.flatMap((section) => {
    const dependencies = manifest[section]
    const lines = Object.entries(
      matchIsRecord(dependencies) ? dependencies : {}
    ).filter(([alias]) => {
      return (
        section !== 'peerDependencies' || !matchIsOptionalPeer(manifest, alias)
      )
    })

    return lines.map(([alias, value]) => {
      const version = readVersion(value)
      const line = matchIsRecord(value)
        ? value.specifier
        : (lockedSpecifiers[alias] ?? version)
      const specifier = typeof line === 'string' ? line : version
      const [, catalogName] = CATALOG_SPECIFIER.exec(specifier) ?? []
      const catalogVersion =
        catalogName === undefined
          ? ''
          : (readCatalogVersion?.(alias, catalogName || 'default') ?? '')
      const target = catalogVersion || version

      return {
        alias,
        name:
          readAliasedName(target) ??
          readLockedName(target) ??
          readAliasedName(specifier) ??
          alias,
        workspace,
        specifier,
        ...(matchIsAddress(target) ? { address: target } : {})
      }
    })
  })
}

export const listDependencies = async (projectDir: string) => {
  const { folders, readCatalogVersion } = await readWorkspaces(projectDir)
  const dependencies = folders.flatMap((workspace) => {
    return readDependencies(
      readManifest(join(projectDir, workspace, 'package.json')),
      workspace,
      readCatalogVersion
    )
  })

  return { dependencies, workspaces: folders }
}
