import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const CONFIG_FILES = [
  'plutot.config.ts',
  'plutot.config.mts',
  'plutot.config.js',
  'plutot.config.mjs'
] as const satisfies readonly string[]

export const findConfigFile = (folder: string) => {
  return CONFIG_FILES.map((file) => {
    return join(folder, file)
  }).find((path) => {
    return existsSync(path)
  })
}

const listFoldersOfRepository = (folder: string): string[] => {
  const parent = dirname(folder)

  return parent === folder || existsSync(join(folder, '.git'))
    ? [folder]
    : [folder, ...listFoldersOfRepository(parent)]
}

export const findRepositoryDir = (start: string) => {
  return (
    listFoldersOfRepository(start).find((folder) => {
      return existsSync(join(folder, '.git'))
    }) ?? start
  )
}

export const findProjectDir = (start: string) => {
  return (
    listFoldersOfRepository(start).find((folder) => {
      return findConfigFile(folder) !== undefined
    }) ?? start
  )
}

export const matchHasConfig = (projectDir: string) => {
  return findConfigFile(projectDir) !== undefined
}
