import { judge } from './find-refusals.ts'
import { keepNew } from './history.ts'
import { loadRules } from './load-rules.ts'

export const refuseNew = async (params: Parameters<typeof keepNew>[0]) => {
  const added = await keepNew(params)

  if (added.length === 0) {
    return []
  }

  const { projectDir } = params
  const rules = await loadRules(projectDir)
  const { createTargetReader } = await import('./target.ts')

  return judge(added, rules, createTargetReader(projectDir)).refusals
}
