import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import type { Dependency } from '#src/project/dependencies.ts'
import { readManifest } from '#src/project/manifest.ts'
import { readAddress, readAskedName } from '#src/project/specifier.ts'

const REMOVE_COMMANDS = new Set([
  'r',
  'remove',
  'rm',
  'un',
  'uninstall',
  'unlink'
])
const UPDATE_COMMANDS = new Set(['up', 'update', 'upgrade'])
const INSTALL_COMMANDS = new Set([
  'a',
  'add',
  'i',
  'in',
  'ins',
  'inst',
  'insta',
  'instal',
  'install',
  'install-test',
  'isnt',
  'isnta',
  'isntal',
  'isntall',
  'it'
])
const FOLDER_OPTIONS = [
  '--cwd',
  '--dir',
  '--prefix',
  '-C'
] as const satisfies readonly string[]
const FILTER_OPTIONS = [
  '--filter',
  '--filter-prod',
  '-F'
] as const satisfies readonly string[]
export const EVERY_WORKSPACE_OF_NPM = '--workspaces'
export const ROOT_TOO_OF_NPM = '--include-workspace-root'
export const WORKSPACE_OPTIONS_OF_NPM = [
  '--workspace',
  '-w'
] as const satisfies readonly string[]
const WORKSPACE_OPTIONS = [...WORKSPACE_OPTIONS_OF_NPM, ...FILTER_OPTIONS]
const OPTIONS_WITH_A_FOLDER: ReadonlySet<string> = new Set([
  ...WORKSPACE_OPTIONS,
  ...FOLDER_OPTIONS
])

type AskedParams = {
  command: string | undefined
  args: readonly string[]
  shellDir: string
  projectDir: string
  workspaces: readonly string[]
}

export const readParentCommand = () => {
  if (process.platform === 'win32') {
    return []
  }

  const linuxFile = `/proc/${process.ppid}/cmdline`

  if (existsSync(linuxFile)) {
    return readFileSync(linuxFile, 'utf8').split('\0')
  }

  try {
    return execFileSync(
      'ps',
      ['-ww', '-o', 'args=', '-p', String(process.ppid)],
      { encoding: 'utf8' }
    )
      .trim()
      .split(/\s+/u)
  } catch {
    return []
  }
}

const matchFollows = (
  args: readonly string[],
  index: number,
  options: readonly string[]
) => {
  return options.includes(args[index - 1] ?? '')
}

export const readCommandName = (args: readonly string[]) => {
  return args.find((argument, index) => {
    return (
      (REMOVE_COMMANDS.has(argument) ||
        UPDATE_COMMANDS.has(argument) ||
        INSTALL_COMMANDS.has(argument)) &&
      !matchFollows(args, index, [...FILTER_OPTIONS, ...FOLDER_OPTIONS])
    )
  })
}

export const dropRemoved = (
  dependencies: readonly Dependency[],
  command: string | undefined,
  args: readonly string[]
) => {
  return REMOVE_COMMANDS.has(command ?? '')
    ? dependencies.filter(({ alias }) => {
        return !args.includes(alias)
      })
    : dependencies
}

const readOptions = (args: readonly string[], options: readonly string[]) => {
  return args.flatMap((argument, index) => {
    const [name = '', value] = argument.split('=', 2)

    if (!options.includes(name)) {
      return []
    }

    return [value ?? args[index + 1] ?? '']
  })
}

const findPackageFolder = (start: string): string => {
  const parent = dirname(start)

  return parent === start || existsSync(join(start, 'package.json'))
    ? start
    : findPackageFolder(parent)
}

const createChoiceMatcher = (choice: string, canNameParent: boolean) => {
  const pattern = join(choice.replaceAll(/^\.{3}|\.{3}$|[{}^]/gu, ''))
    .replace(/\/$/u, '')
    .replaceAll(/[.+?$()|[\]\\]/gu, String.raw`\$&`)
    .replaceAll(/\*+/gu, '.*')
  const matcher = new RegExp(
    `^${pattern}${canNameParent ? '(?:/[^/]+)?' : ''}$`,
    'u'
  )

  return (text: string) => {
    return matcher.test(text)
  }
}

const toRealPath = (path: string) => {
  return existsSync(path) ? realpathSync(path) : path
}

const readWorkspaceName = (folder: string) => {
  const path = join(folder, 'package.json')
  const name = existsSync(path) ? readManifest(path).name : ''

  return typeof name === 'string' ? name : ''
}

const findWorkspaces = ({
  args,
  shellDir,
  projectDir,
  workspaces
}: AskedParams) => {
  const root = realpathSync(projectDir)
  const choicesOfNpm = readOptions(args, WORKSPACE_OPTIONS_OF_NPM)
  const choices = [...choicesOfNpm, ...readOptions(args, FILTER_OPTIONS)]
  const hasRoot = args.includes(ROOT_TOO_OF_NPM)

  if (choices.length === 0 && args.includes(EVERY_WORKSPACE_OF_NPM)) {
    return workspaces.filter((workspace) => {
      return hasRoot || workspace !== '.'
    })
  }

  if (
    choices.length === 0 &&
    (args.includes('-r') || args.includes('--recursive'))
  ) {
    return workspaces
  }

  const [folderOption = ''] = readOptions(args, FOLDER_OPTIONS)
  const folder = resolve(shellDir, folderOption)
  const realFolder = existsSync(folder) ? realpathSync(folder) : root
  const typedIn = relative(root, findPackageFolder(realFolder))
  const names = new Map(
    workspaces.map((workspace) => {
      return [workspace, readWorkspaceName(join(root, workspace))]
    })
  )
  const takenNames = new Set(names.values())
  const matchers = choices.map((choice) => {
    const isExcluded = choice.startsWith('!')
    const wanted = choice.replace(/^!/u, '')
    const matchIsWanted = createChoiceMatcher(
      /^(?:\.{1,2}(?:\/|$)|\/)/u.test(wanted)
        ? relative(root, toRealPath(resolve(realFolder, wanted)))
        : wanted,
      choicesOfNpm.includes(choice)
    )

    return { isExcluded, matchIsWanted }
  })
  const matchIsNamed = (workspace: string, isExcluded: boolean) => {
    const name = names.get(workspace) ?? ''
    const nameWithoutScope = name.replace(/^@[^/]+\//u, '')
    const texts = [
      join(workspace),
      name,
      ...(takenNames.has(nameWithoutScope) ? [] : [nameWithoutScope])
    ]

    return matchers.some((matcher) => {
      return (
        matcher.isExcluded === isExcluded && texts.some(matcher.matchIsWanted)
      )
    })
  }
  const hasOnlyExclusions = matchers.every(({ isExcluded }) => {
    return isExcluded
  })
  const chosenWorkspaces =
    matchers.length === 0
      ? []
      : workspaces.filter((workspace) => {
          return (
            (hasRoot && workspace === '.') ||
            (!matchIsNamed(workspace, true) &&
              (hasOnlyExclusions || matchIsNamed(workspace, false)))
          )
        })

  return chosenWorkspaces.length > 0
    ? chosenWorkspaces
    : [
        workspaces.find((workspace) => {
          return join(workspace) === typedIn
        }) ?? '.'
      ]
}

export const listAsked = (params: AskedParams): Dependency[] => {
  if (!INSTALL_COMMANDS.has(params.command ?? '')) {
    return []
  }

  const matchIsValueOfOption = (index: number) => {
    return OPTIONS_WITH_A_FOLDER.has(params.args[index - 1] ?? '')
  }
  const commandIndex = params.args.findIndex((argument, index) => {
    return INSTALL_COMMANDS.has(argument) && !matchIsValueOfOption(index)
  })
  const asked = params.args.flatMap((argument, index) => {
    const name =
      matchIsValueOfOption(index) ||
      index === commandIndex ||
      argument.startsWith('-')
        ? undefined
        : readAskedName(argument)

    const [, specifier = ''] = /^.[^@]*@(.+)$/u.exec(argument) ?? []

    return name === undefined
      ? []
      : [{ name, specifier, ...readAddress([argument]) }]
  })

  return findWorkspaces(params).flatMap((workspace) => {
    return asked.map((dependency) => {
      return {
        ...dependency,
        alias: dependency.name,
        workspace
      }
    })
  })
}
