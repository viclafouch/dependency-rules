import { keepNew } from '#src/project/history.ts'
import { judge } from './find-refusals.ts'
import { addFilesThatNameIt } from './leftovers.ts'
import type { LoadOptions } from './lists.ts'
import { loadRules } from './load-rules.ts'
import { addKnownPackages, matchIsApproved } from './new-packages.ts'
import { findRule, readRulesOf } from './rule-book.ts'

type RefuseParams = Parameters<typeof keepNew>[0] & Pick<LoadOptions, 'warn'>

export const refuseNew = async (params: RefuseParams) => {
  const added = await keepNew(params)

  if (added.length === 0) {
    return []
  }

  const { projectDir, warn, committed, readLocked } = params
  const book = await addKnownPackages(
    await loadRules(projectDir, { isInstall: true, warn }),
    {
      dependencies: added,
      projectDir,
      committed,
      readUncommitted: readLocked
    }
  )
  const ruled = added.filter((dependency) => {
    return (
      findRule(dependency, readRulesOf(book, dependency.workspace)) !==
        undefined || !matchIsApproved(dependency, book)
    )
  })

  if (ruled.length === 0) {
    return []
  }

  const { createTargetReader } = await import('#src/project/target.ts')

  const { refusals } = judge(ruled, book, createTargetReader(projectDir))

  return refusals.length === 0
    ? refusals
    : addFilesThatNameIt(refusals, projectDir)
}
