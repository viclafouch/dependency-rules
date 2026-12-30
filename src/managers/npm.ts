import { listDependencies } from '#src/project/dependencies.ts'
import { readCommitted } from '#src/project/history.ts'
import { readLockedDependencies } from '#src/project/locked.ts'
import { createRefusalError } from '#src/rules/find-refusals.ts'
import { refuseNew } from '#src/rules/refuse.ts'
import { dropRemoved, listAsked } from './command.ts'
import { NPM_OPTIONS_WITH_A_VALUE } from './npm-options.ts'
import {
  dropWorkspaceSwitches,
  readWorkspaceOptions
} from './npm-workspaces.ts'
import { leaveProof } from './proof.ts'

const dropValuesOfOptions = (args: readonly string[]) => {
  return args.filter((argument, index) => {
    const option = args[index - 1] ?? ''
    const isSwitch = argument === 'true' || argument === 'false'

    return !(
      option.startsWith('--') &&
      (isSwitch || NPM_OPTIONS_WITH_A_VALUE.has(option.slice(2)))
    )
  })
}

export const refuseNewPackages = async (projectDir: string) => {
  leaveProof()
  const typed = process.argv.slice(2)
  const args = [
    ...dropWorkspaceSwitches(dropValuesOfOptions(typed)),
    ...readWorkspaceOptions(typed)
  ]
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
