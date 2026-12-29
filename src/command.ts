import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import type { Dependency } from './dependencies.ts'
import { readManifest } from './manifest.ts'
import { readAskedName } from './specifier.ts'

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
const WORKSPACE_OPTIONS = [
  '--workspace',
  '-w',
  '--filter',
  '--filter-prod',
  '-F'
] as const satisfies readonly string[]

type AskedParams = {
  command: string | undefined
  args: readonly string[]
  shellDir: string
  projectDir: string
  workspaces: readonly string[]
}

export const readParentCommand = () => {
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

export const readCommandName = (args: readonly string[]) => {
  return args.find((argument) => {
    return (
      REMOVE_COMMANDS.has(argument) ||
      UPDATE_COMMANDS.has(argument) ||
      INSTALL_COMMANDS.has(argument)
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
  const typedIn = existsSync(folder)
    ? relative(root, findPackageFolder(realpathSync(folder)))
    : ''
  const matchers = choices.map(createChoiceMatcher)
  const chosenWorkspaces = workspaces.filter((workspace) => {
    const name = readWorkspaceName(join(root, workspace))

    return matchers.some((matchIsChosen) => {
      return matchIsChosen(join(workspace)) || matchIsChosen(name)
    })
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

  const askedNames = params.args.flatMap((argument, index) => {
    const isValueOfOption = [...WORKSPACE_OPTIONS, ...FOLDER_OPTIONS].some(
      (option) => {
        return params.args[index - 1] === option
      }
    )

    return isValueOfOption ? [] : (readAskedName(argument) ?? [])
  })

  return findWorkspaces(params).flatMap((workspace) => {
    return askedNames.map((name) => {
      return { alias: name, name, workspace, specifier: '' }
    })
  })
}
