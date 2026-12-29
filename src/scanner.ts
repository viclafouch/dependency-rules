import {
  dropRemoved,
  listAsked,
  readCommandName,
  readParentCommand
} from './command.ts'
import { type Dependency, listDependencies } from './dependencies.ts'
import { describeRefusals } from './find-refusals.ts'
import { readCommitted } from './history.ts'
import { findProjectDir } from './load-rules.ts'
import { readLockedDependencies } from './locked.ts'
import { leaveProof } from './proof.ts'
import { refuseNew } from './refuse.ts'

type ScannedPackage = { name: string; requestedRange?: string }

type ReadAskedParams = {
  packages: readonly ScannedPackage[]
  args: readonly string[]
  projectDir: string
  workspaces: readonly string[]
}

const listAskedOfBun = (params: ReadAskedParams): Dependency[] => {
  const { packages, args } = params
  const scanned = new Set(
    packages.map(({ name }) => {
      return name
    })
  )
  const namesOfAddresses = packages.flatMap(({ name, requestedRange }) => {
    return requestedRange !== undefined && args.includes(requestedRange)
      ? [name]
      : []
  })

  return listAsked({
    ...params,
    command: readCommandName(args),
    args: [...args, ...namesOfAddresses],
    shellDir: process.env.PWD ?? process.cwd()
  }).filter(({ name }) => {
    return scanned.has(name)
  })
}

export const scanner = {
  version: '1',
  scan: async ({ packages }: { packages: readonly ScannedPackage[] }) => {
    leaveProof()
    const projectDir = findProjectDir(process.cwd())
    const { dependencies, workspaces } = await listDependencies(projectDir)
    const committed = readCommitted(projectDir, workspaces)
    const isBun = process.versions.bun !== undefined
    const args = isBun ? readParentCommand() : []
    const asked = isBun
      ? listAskedOfBun({ packages, args, projectDir, workspaces })
      : []
    const refusals = await refuseNew({
      dependencies: dropRemoved(
        [...dependencies, ...asked],
        readCommandName(args),
        args
      ),
      projectDir,
      committed,
      readLocked: async () => {
        return readLockedDependencies(projectDir, isBun ? 'bun' : 'aube')
      }
    })

    return refusals.map((refusal, index) => {
      const isLast = index === refusals.length - 1

      return {
        level: 'fatal',
        package: refusal.name,
        url: null,
        description: describeRefusals([refusal], isLast ? undefined : '')
      }
    })
  }
}
