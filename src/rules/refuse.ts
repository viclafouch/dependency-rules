import { keepNew } from '#src/project/history.ts'
import { letProjectIn } from './allow-only.ts'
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
  const rules = await loadRules(projectDir, { isInstall: true, warn })
  await letProjectIn(rules, projectDir, async () => {
    const { hasCommit, dependencies } = await committed

    return hasCommit ? dependencies : readLocked()
  })
  const ruled = added.filter((dependency) => {
    return findRule(dependency, rules) !== undefined
  })

  if (ruled.length === 0) {
    return []
  }

  const { createTargetReader } = await import('#src/project/target.ts')

  const { refusals } = judge(ruled, rules, createTargetReader(projectDir))

  return refusals.length === 0
    ? refusals
    : addFilesThatNameIt(refusals, projectDir)
}
