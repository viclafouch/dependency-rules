import { dropRemoved, listAsked } from './command.ts'
import { listDependencies } from './dependencies.ts'
import { createRefusalError } from './find-refusals.ts'
import { readCommitted } from './history.ts'
import { readLockedDependencies } from './locked.ts'
import { leaveProof } from './proof.ts'
import { refuseNew } from './refuse.ts'

export const refuseNewPackages = async (projectDir: string) => {
  leaveProof()
  const args = process.argv.slice(2)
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
