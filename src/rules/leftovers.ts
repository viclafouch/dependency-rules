import { existsSync } from 'node:fs'
import { join, posix } from 'node:path'
import {
  type Dependency,
  listDependencies,
  readDependencies
} from '#src/project/dependencies.ts'
import { readManifest } from '#src/project/manifest.ts'
import { matchHasInCatalog, readYamlFiles } from '#src/project/workspaces.ts'
import type { Refusal } from './find-refusals.ts'

const toKey = ({ workspace, alias }: Dependency) => {
  return `${workspace}>${alias}`
}

const findManifest = ({ workspace, alias }: Refusal, projectDir: string) => {
  const file = posix.join(workspace, 'package.json')
  const path = join(projectDir, file)
  const isNamed =
    existsSync(path) &&
    readDependencies(readManifest(path), workspace).some((dependency) => {
      return dependency.alias === alias
    })

  return isNamed ? [file] : []
}

const findCatalogs = async (
  refusals: readonly Refusal[],
  projectDir: string
) => {
  const yamlFiles = await readYamlFiles(projectDir)
  const files = yamlFiles.filter(({ text }) => {
    return refusals.some(({ alias }) => {
      return text.includes(alias)
    })
  })

  if (files.length === 0) {
    return []
  }

  const { dependencies } = await listDependencies(projectDir)
  const refused = new Set(refusals.map(toKey))
  const others = dependencies.filter((dependency) => {
    return (
      dependency.specifier.startsWith('catalog:') &&
      !refused.has(toKey(dependency))
    )
  })
  const free = refusals.filter(({ alias }) => {
    return !others.some((dependency) => {
      return dependency.alias === alias
    })
  })
  const lines = await Promise.all(
    files.flatMap(({ path, text }) => {
      return free.map(async ({ alias }) => {
        return (await matchHasInCatalog(text, alias))
          ? [{ file: path, alias }]
          : []
      })
    })
  )

  return lines.flat()
}

export const addFilesThatNameIt = async (
  refusals: readonly Refusal[],
  projectDir: string
): Promise<Refusal[]> => {
  const catalogs = await findCatalogs(refusals, projectDir)

  return refusals.map((refusal) => {
    const files = catalogs.flatMap(({ file, alias }) => {
      return alias === refusal.alias ? [file] : []
    })

    return {
      ...refusal,
      filesThatNameIt: [...findManifest(refusal, projectDir), ...files]
    }
  })
}
