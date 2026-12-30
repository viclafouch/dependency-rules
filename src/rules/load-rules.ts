import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CONFIG_FILES, findConfigFile } from '#src/project/find-folders.ts'
import { matchIsRecord } from '#src/project/manifest.ts'
import type { Approved } from './allow-only.ts'
import type { Rule } from './config.ts'
import { BUNDLED_LISTS, type LoadOptions, readList } from './lists.ts'
import { parseConfig, type ParsedConfig } from './parse-config.ts'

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

  const { lists, ...choices } = parseConfig(
    await importConfigFile(configFile),
    basename(configFile)
  )

  return { ...choices, lists: askedLists.length > 0 ? askedLists : lists }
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

const listAllowed = (rules: ParsedConfig['rules']) => {
  return rules.flatMap(([name, rule]) => {
    return rule === 'allow' ||
      rule.allowIn !== undefined ||
      rule.allowFrom !== undefined
      ? [name]
      : []
  })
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
  const rules = new Map<string, Rule | 'allow'>()

  for (const [name, rule] of [...lists, config].flatMap((list) => {
    return list.rules
  })) {
    const known = rules.get(name)
    rules.set(
      name,
      rule === 'allow' || known === 'allow' || known === undefined
        ? rule
        : mergeRules(known, rule)
    )
  }

  const named = new Set(config.allowOnly)
  const own = new Set(
    config.rules.map(([name]) => {
      return name
    })
  )

  for (const name of named.difference(own)) {
    rules.set(name, 'allow')
  }

  const approved: Approved =
    config.allowOnly === undefined
      ? null
      : new Set([
          'plutot',
          ...named,
          ...listAllowed(config.rules),
          ...new Set(config.lists).difference(BUNDLED_LISTS)
        ])

  return { rules, approved }
}
