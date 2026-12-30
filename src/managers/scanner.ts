import { type Dependency, listDependencies } from '#src/project/dependencies.ts'
import { findProjectDir } from '#src/project/find-folders.ts'
import { readCommitted } from '#src/project/history.ts'
import { readLockedDependencies } from '#src/project/locked.ts'
import { describeRefusals, readNextStep } from '#src/rules/find-refusals.ts'
import { refuseNew } from '#src/rules/refuse.ts'
import {
  dropRemoved,
  listAsked,
  readCommandName,
  readParentCommand
} from './command.ts'
import { leaveProof } from './proof.ts'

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
    return requestedRange !== undefined &&
      args.some((argument) => {
        return (
          argument === requestedRange ||
          (requestedRange.includes('/') &&
            argument.endsWith(`@${requestedRange}`))
        )
      })
      ? [`${name}@${requestedRange}`]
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
    const warnings: string[] = []
    const collect = (message: string) => {
      warnings.push(message)
    }
    const refusals = await refuseNew({
      ...(isBun ? {} : { warn: collect }),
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

    const refused = refusals.map((refusal, index) => {
      const isLast = index === refusals.length - 1

      return {
        level: 'fatal',
        package: refusal.name,
        url: null,
        description: describeRefusals(
          [refusal],
          isLast ? readNextStep(refusals) : ''
        )
      }
    })

    return [
      ...warnings.map((description) => {
        return { level: 'warn', package: 'plutot', url: null, description }
      }),
      ...refused
    ]
  }
}
