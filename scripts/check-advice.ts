import { spawn } from 'node:child_process'
import { text } from 'node:stream/consumers'
import { z } from 'zod'
import recommended from '#rules/recommended.json' with { type: 'json' }
import opinionated from '#rules/viclafouch/opinionated.json' with { type: 'json' }
import type { Rule } from '#src/rules/config.ts'

const LANES = 4
const OLDEST_RELEASE_IN_DAYS = 1095
const DAY_MS = 86_400_000
const NAMES_OF_ONE_WORD = new Set([
  'ajv',
  'bcrypt',
  'bcryptjs',
  'beasties',
  'better-auth',
  'c8',
  'clsx',
  'cn',
  'coffeescript',
  'crawlee',
  'fallow',
  'hono',
  'httpxy',
  'joi',
  'jose',
  'knip',
  'lefthook',
  'lexical',
  'mailgun.js',
  'mediabunny',
  'motion',
  'msw',
  'neostandard',
  'open',
  'oxfmt',
  'oxlint',
  'pg',
  'pino',
  'pinia',
  'playwright',
  'pug',
  'sass',
  'sharp',
  'sonda',
  'sonner',
  'srvx',
  'terser',
  'tsdown',
  'tsrs',
  'turbo',
  'typescript',
  'vike',
  'vite',
  'vitest',
  'yaml',
  'zod'
])
const NO_PACKAGES = new Set(['built-in', 'line-clamp'])
const NAME_WITH_A_MARK = /^(?:@[\w.-]+\/[\w.-]+|[a-z][a-z\d]*(?:-[a-z\d]+)+)$/u

const listAdvised = (rules: readonly Rule[]) => {
  const words = rules
    .filter(({ builtIn }) => {
      return builtIn !== true
    })
    .flatMap(({ use = '', otherwise = '' }) => {
      return `${use} ${otherwise}`.split(/[\s,]+/u)
    })

  return [...new Set(words)]
    .filter((word) => {
      return (
        !NO_PACKAGES.has(word) &&
        (NAMES_OF_ONE_WORD.has(word) || NAME_WITH_A_MARK.test(word))
      )
    })
    .toSorted()
}

const PACKAGE_SCHEMA = z.object({
  version: z.string(),
  deprecated: z.string().optional(),
  time: z.record(z.string(), z.string())
})
const HOLES_SCHEMA = z.object({
  vulns: z.array(z.object({ id: z.string() })).default([])
})

const readPackage = async (name: string) => {
  const { stdout } = spawn(
    'pnpm',
    ['view', name, 'version', 'deprecated', 'time', '--json'],
    { stdio: ['ignore', 'pipe', 'inherit'] }
  )

  return PACKAGE_SCHEMA.parse(JSON.parse(await text(stdout)))
}

const findProblems = async (name: string) => {
  const { version, deprecated, time } = await readPackage(name)
  const [day = ''] = (time[version] ?? '').split('T')
  const report = await fetch('https://api.osv.dev/v1/query', {
    method: 'POST',
    body: JSON.stringify({ version, package: { name, ecosystem: 'npm' } })
  })
  const { vulns } = HOLES_SCHEMA.parse(await report.json())

  return [
    ...(deprecated ? [`is deprecated: ${deprecated}`] : []),
    ...(Date.now() - Date.parse(day) > OLDEST_RELEASE_IN_DAYS * DAY_MS
      ? [`has no release since ${day}`]
      : []),
    ...vulns.map(({ id }) => {
      return `has a known hole in ${version}: ${id}`
    })
  ]
}

const names = listAdvised([
  ...Object.values(recommended.rules),
  ...Object.values(opinionated.rules)
])

const readLane = async (lane: readonly string[]) => {
  return lane.reduce<Promise<string[]>>(async (before, name) => {
    const known = await before
    const problems = await findProblems(name)

    return [
      ...known,
      ...problems.map((problem) => {
        return `${name} ${problem}`
      })
    ]
  }, Promise.resolve([]))
}

const lanes = Object.values(
  Object.groupBy(names.entries(), ([index]) => {
    return index % LANES
  })
)
const answers = await Promise.all(
  lanes.map(async (lane = []) => {
    return readLane(
      lane.map(([, name]) => {
        return name
      })
    )
  })
)
const reports = answers.flat()

if (reports.length > 0) {
  console.error(reports.join('\n'))
  process.exitCode = 1
}
