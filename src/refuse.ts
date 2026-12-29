import { findRule, judge } from './find-refusals.ts'
import { keepNew } from './history.ts'
import { addFilesThatNameIt } from './leftovers.ts'
import { loadRules } from './load-rules.ts'

export const refuseNew = async (params: Parameters<typeof keepNew>[0]) => {
  const added = await keepNew(params)

  if (added.length === 0) {
    return []
  }

  const { projectDir } = params
  const rules = await loadRules(projectDir, { isInstall: true })
  const ruled = added.filter((dependency) => {
    return findRule(dependency, rules) !== undefined
  })

  if (ruled.length === 0) {
    return []
  }

  const { createTargetReader } = await import('./target.ts')

  const { refusals } = judge(ruled, rules, createTargetReader(projectDir))

  return refusals.length === 0
    ? refusals
    : addFilesThatNameIt(refusals, projectDir)
}
