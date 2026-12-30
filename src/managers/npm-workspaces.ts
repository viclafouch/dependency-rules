import {
  EVERY_WORKSPACE_OF_NPM,
  ROOT_TOO_OF_NPM,
  WORKSPACE_OPTIONS_OF_NPM
} from './command.ts'

const EVERY = ['workspaces', 'ws'] as const satisfies readonly string[]
const ROOT_TOO = [
  'include-workspace-root',
  'iwr'
] as const satisfies readonly string[]

const readEnvironment = (option: string) => {
  const variable = `npm_config_${option.replaceAll('-', '_')}`

  return (
    Object.entries(process.env).find(([name]) => {
      return name.toLowerCase() === variable
    })?.[1] ?? ''
  )
}

const matchIsOn = (value: string) => {
  return value !== '' && value.toLowerCase() !== 'false'
}

const readSwitch = (
  args: readonly string[],
  names: readonly [string, string]
) => {
  const answers = args.flatMap((argument, index) => {
    const [option = '', value = args[index + 1] ?? 'true'] = argument.split(
      '=',
      2
    )
    const isNamed = names.some((name) => {
      return option === `--${name}`
    })
    const isDenied = names.some((name) => {
      return option === `--no-${name}`
    })

    return isNamed || isDenied ? [isNamed && matchIsOn(value)] : []
  })

  return answers.at(-1) ?? matchIsOn(readEnvironment(names[0]))
}

const matchIsSwitch = (argument: string) => {
  return [...EVERY, ...ROOT_TOO].some((name) => {
    return new RegExp(`^--(?:no-)?${name}(?:=|$)`, 'u').test(argument)
  })
}

const matchNamesWorkspace = (argument: string) => {
  return WORKSPACE_OPTIONS_OF_NPM.some((option) => {
    return argument === option || argument.startsWith(`${option}=`)
  })
}

export const dropWorkspaceSwitches = (args: readonly string[]) => {
  return args.filter((argument) => {
    return !matchIsSwitch(argument)
  })
}

export const readWorkspaceOptions = (args: readonly string[]) => {
  const chosen = args.some(matchNamesWorkspace)
    ? []
    : readEnvironment('workspace').split('\n\n').filter(Boolean)

  return [
    ...(readSwitch(args, EVERY) ? [EVERY_WORKSPACE_OF_NPM] : []),
    ...(readSwitch(args, ROOT_TOO) ? [ROOT_TOO_OF_NPM] : []),
    ...chosen.map((workspace) => {
      return `--workspace=${workspace}`
    })
  ]
}
