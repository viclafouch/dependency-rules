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
  'install',
  'install-test'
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
const WORKSPACE_OPTIONS_OF_NPM = [
  '--workspace',
  '-w'
] as const satisfies readonly string[]
const WORKSPACE_OPTIONS = [...WORKSPACE_OPTIONS_OF_NPM, ...FILTER_OPTIONS]
export const OPTIONS_WITH_A_FOLDER: ReadonlySet<string> = new Set([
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

const createChoiceMatcher = (choice: string) => {
  const pattern = join(choice.replaceAll(/^\.{3}|\.{3}$|[{}^]/gu, ''))
    .replace(/\/$/u, '')
    .replaceAll(/[.+?$()|[\]\\]/gu, String.raw`\$&`)
    .replaceAll(/\*+/gu, '.*')
  const matcher = new RegExp(`^${pattern}$`, 'u')

  return (text: string) => {
    return matcher.test(text)
  }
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
  const choices = readOptions(args, WORKSPACE_OPTIONS)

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
      /^\.\.?(?:\/|$)/u.test(wanted)
        ? relative(root, resolve(realFolder, wanted))
        : wanted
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
            !matchIsNamed(workspace, true) &&
            (hasOnlyExclusions || matchIsNamed(workspace, false))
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

  const commandIndex = params.args.findIndex((argument) => {
    return INSTALL_COMMANDS.has(argument)
  })
  const asked = params.args.flatMap((argument, index) => {
    const isValueOfOption = OPTIONS_WITH_A_FOLDER.has(
      params.args[index - 1] ?? ''
    )
    const name =
      isValueOfOption || index === commandIndex || argument.startsWith('-')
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
