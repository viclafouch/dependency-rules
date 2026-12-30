import { performance } from 'node:perf_hooks'
import {
  createSandbox,
  createWebManifest,
  MANAGERS
} from '#tests/helpers/project.ts'

const RUNS = 11
const WORKSPACES = 50

const measure = async (command: () => Promise<{ output: string }>) => {
  const durations: number[] = []

  while (durations.length < RUNS) {
    const start = performance.now()
    await command()
    durations.push(performance.now() - start)
  }

  const [median = 0] = durations
    .toSorted((left, right) => {
      return left - right
    })
    .slice(Math.floor(RUNS / 2))

  return Math.round(median)
}

const createLargeProject = async (
  sandbox: Awaited<ReturnType<typeof createSandbox>>,
  install: string
) => {
  const project = sandbox.copyTemplate('large')
  project.write(
    Object.fromEntries(
      Array.from({ length: WORKSPACES }, (_, index) => {
        return [
          `apps/app-${index}/package.json`,
          createWebManifest({ ms: '2' }).replace('"web"', `"app-${index}"`)
        ]
      })
    )
  )
  await project.run(install)
  await project.commit()

  return project
}

for (const manager of Object.values(MANAGERS)) {
  const { name } = manager
  const [withRules, withoutRules] = await Promise.all([
    createSandbox(manager),
    createSandbox(manager, { hasRules: false })
  ])
  const install = `${name} install`
  const guarded = await createLargeProject(withRules, install)
  const bare = await createLargeProject(withoutRules, install)
  const before = await measure(async () => {
    return bare.run(install)
  })
  const after = await measure(async () => {
    return guarded.run(install)
  })
  const refusal = await measure(async () => {
    return guarded.run(`${name} add moment`, { cwd: 'apps/web' })
  })
  process.stdout.write(
    `${name}: install ${before} ms, with the rules ${after} ms, refusal ${refusal} ms\n`
  )
  withRules.close()
  withoutRules.close()
}
