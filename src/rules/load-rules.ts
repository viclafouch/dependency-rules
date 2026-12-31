import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CONFIG_FILES, findConfigFile } from '#src/project/find-folders.ts'
import { matchIsRecord } from '#src/project/manifest.ts'
import { readWorkspaceNames, readWorkspaces } from '#src/project/workspaces.ts'
import { type LoadOptions, readList, readRecommended } from './lists.ts'
import { parseConfig } from './parse-config.ts'
import { addRules, type RuleBook } from './rule-book.ts'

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

const readConfig = async (projectDir: string, isInstall: boolean) => {
  const file = findConfigFile(projectDir)

  if (file !== undefined) {
    return parseConfig(await importConfigFile(file), basename(file))
  }

  if (isInstall) {
    throw new Error(`plutot found no ${CONFIG_FILES[0]}`)
  }

  return parseConfig({}, CONFIG_FILES[0])
}

export const loadRules = async (
  projectDir: string,
  options: LoadOptions = {}
): Promise<RuleBook> => {
  const { isInstall = false, lists = [] } = options
  const config = await readConfig(projectDir, isInstall)
  const followed = lists.length > 0 ? lists : config.extends
  const own = new Set(await readWorkspaceNames(projectDir))
  const recommended = await readRecommended(config.recommended, projectDir)
  const facts = recommended.filter(([name]) => {
    return !own.has(name)
  })
  const shared = followed.flatMap((name) => {
    return readList(name, projectDir, options)
  })

  const { folders: workspaces } =
    config.overrides.length === 0
      ? { folders: [] }
      : await readWorkspaces(projectDir)

  return {
    rules: addRules(new Map(), [...facts, ...shared, ...config.rules]),
    overrides: config.overrides,
    workspaces,
    known:
      config.newPackages === 'ask' ? new Set(['plutot', ...followed]) : null
  }
}
