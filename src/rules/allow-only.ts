import type { Dependency } from '#src/project/dependencies.ts'
import { type Committed, readNamesIn } from '#src/project/history.ts'
import { readWorkspaceNames } from '#src/project/workspaces.ts'
import type { Rule } from './config.ts'

export type Approved = ReadonlySet<string> | null

export const NOT_APPROVED = {
  why: 'It is not in `allowOnly`, the packages that the plutot config lets in.'
} as const satisfies Rule

const LOCAL_FOLDER =
  /^(?:(?:workspace|link|portal):|(?:file:|~\/|\/|[a-z]:[\\/]|\.{1,2}(?:[\\/]|$))(?!.*\.(?:tar|tgz|tar\.gz)$))/iu

export const matchIsApproved = (
  { name, specifier }: Dependency,
  approved: Approved
) => {
  return (
    approved === null ||
    approved.has(name) ||
    approved.has(`${name.split('/')[0]}/*`) ||
    LOCAL_FOLDER.test(specifier)
  )
}

type ApproveParams = {
  approved: Approved
  dependencies: readonly Dependency[]
  projectDir: string
  committed: Promise<Committed | null>
  readUncommitted: () => Promise<readonly Dependency[]>
}

const readNames = (dependencies: readonly Dependency[]) => {
  return dependencies.map(({ name }) => {
    return name
  })
}

export const approveWhatIsThere = async ({
  approved,
  dependencies,
  projectDir,
  committed,
  readUncommitted
}: ApproveParams): Promise<Approved> => {
  const unknown = dependencies.filter((dependency) => {
    return !matchIsApproved(dependency, approved)
  })

  if (approved === null || unknown.length === 0) {
    return approved
  }

  const last = await committed
  const known =
    last?.hasCommit === true && last.texts.root !== null
      ? await readNamesIn(unknown, projectDir, last)
      : readNames(await readUncommitted())

  return new Set([
    ...approved,
    ...known,
    ...(await readWorkspaceNames(projectDir))
  ])
}
