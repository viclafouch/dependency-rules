import { listDependencies } from '#src/project/dependencies.ts'
import { readCommitted } from '#src/project/history.ts'
import { readLockedDependencies } from '#src/project/locked.ts'
import { createRefusalError } from '#src/rules/find-refusals.ts'
import { refuseNew } from '#src/rules/refuse.ts'
import { dropRemoved, listAsked, OPTIONS_WITH_A_FOLDER } from './command.ts'
import { leaveProof } from './proof.ts'

const dropValuesOfOptions = (args: readonly string[]) => {
  return args.filter((argument, index) => {
    const option = args[index - 1] ?? ''

    if (!option.startsWith('--') || OPTIONS_WITH_A_FOLDER.has(option)) {
      return true
    }

    const setting = `npm_config_${option.slice(2).replaceAll('-', '_')}`

    return process.env[setting]?.split('\n').includes(argument) !== true
  })
}

export const refuseNewPackages = async (projectDir: string) => {
  leaveProof()
  const args = dropValuesOfOptions(process.argv.slice(2))
  const command = process.env.npm_command
  const { dependencies, workspaces } = await listDependencies(projectDir)
  const committed = readCommitted(projectDir, workspaces)
  const asked = listAsked({
    command,
    args,
    shellDir: process.cwd(),
    projectDir,
    workspaces
  })
  const refusals = await refuseNew({
    dependencies: dropRemoved([...dependencies, ...asked], command, args),
    projectDir,
    committed,
    readLocked: async () => {
      return readLockedDependencies(projectDir, 'npm')
    }
  })

  if (refusals.length > 0) {
    throw createRefusalError(refusals)
  }
}
