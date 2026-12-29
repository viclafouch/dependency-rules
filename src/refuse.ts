import { findRule, judge } from './find-refusals.ts'
import { keepNew } from './history.ts'
import { addFilesThatNameIt } from './leftovers.ts'
import type { LoadOptions } from './lists.ts'
import { loadRules } from './load-rules.ts'

type RefuseParams = Parameters<typeof keepNew>[0] & Pick<LoadOptions, 'warn'>

export const refuseNew = async (params: RefuseParams) => {
  const added = await keepNew(params)

  if (added.length === 0) {
    return []
  }

  const { projectDir, dependencies, warn } = params
  const incoming = new Set(
    dependencies.map(({ name }) => {
      return name
    })
  )
  const rules = await loadRules(projectDir, { incoming, warn })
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
