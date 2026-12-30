import { keepNew } from '#src/project/history.ts'
import { approveWhatIsThere, matchIsApproved } from './allow-only.ts'
import { findRule, judge } from './find-refusals.ts'
import { addFilesThatNameIt } from './leftovers.ts'
import type { LoadOptions } from './lists.ts'
import { loadRules } from './load-rules.ts'

type RefuseParams = Parameters<typeof keepNew>[0] & Pick<LoadOptions, 'warn'>

export const refuseNew = async (params: RefuseParams) => {
  const added = await keepNew(params)

  if (added.length === 0) {
    return []
  }

  const { projectDir, warn, committed, readLocked } = params
  const choices = await loadRules(projectDir, { isInstall: true, warn })
  const { rules } = choices
  const approved = await approveWhatIsThere({
    approved: choices.approved,
    dependencies: added,
    projectDir,
    committed,
    readUncommitted: readLocked
  })
  const ruled = added.filter((dependency) => {
    return (
      findRule(dependency, rules) !== undefined ||
      !matchIsApproved(dependency, approved)
    )
  })

  if (ruled.length === 0) {
    return []
  }

  const { createTargetReader } = await import('#src/project/target.ts')

  const { refusals } = judge(
    ruled,
    { rules, approved },
    createTargetReader(projectDir)
  )

  return refusals.length === 0
    ? refusals
    : addFilesThatNameIt(refusals, projectDir)
}
