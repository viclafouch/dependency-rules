import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Rule } from './config.ts'
import { type LoadOptions, readList } from './lists.ts'
import { matchIsRecord } from './manifest.ts'
import { parseConfig, type ParsedConfig } from './parse-config.ts'

const CONFIG_FILES = [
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

const importConfigFile = async (file: string) => {
  try {
    const configModule: unknown = await import(pathToFileURL(file).href)

    return matchIsRecord(configModule) ? await configModule.default : null
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)

    throw new Error(`plutot cannot read ${basename(file)}: ${reason}`, {
      cause: error
    })
  }
}

const importConfig = async (
  projectDir: string,
  askedLists: readonly string[]
): Promise<ParsedConfig> => {
  const configFile = findConfigFile(projectDir)

  if (configFile === undefined && askedLists.length > 0) {
    return { lists: askedLists, rules: [] }
  }

  if (configFile === undefined) {
    throw new Error(`plutot found no ${CONFIG_FILES[0]}`)
  }

  const { lists, rules } = parseConfig(
    await importConfigFile(configFile),
    basename(configFile)
  )

  return { lists: askedLists.length > 0 ? askedLists : lists, rules }
}

const mergeRules = (known: Rule, rule: Rule): Rule => {
  if (rule.use === undefined) {
    return { ...known, ...rule }
  }

  const {
    builtIn: _builtIn,
    needs: _needs,
    otherwise: _otherwise,
    ...kept
  } = known

  return { ...kept, ...rule }
}

export const loadRules = async (
  projectDir: string,
  options: LoadOptions = {}
) => {
  const config = await importConfig(projectDir, options.lists ?? [])
  const lists = await Promise.all(
    config.lists.map(async (name) => {
      return readList(name, projectDir, options)
    })
  )
  const rules = new Map<string, Rule | 'off'>()

  for (const [name, rule] of [...lists, config].flatMap((list) => {
    return list.rules
  })) {
    const known = rules.get(name)
    rules.set(
      name,
      rule === 'off' || known === 'off' || known === undefined
        ? rule
        : mergeRules(known, rule)
    )
  }

  return rules
}
