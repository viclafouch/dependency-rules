import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import recommended from '../rules/recommended.json' with { type: 'json' }
import opinionated from '../rules/viclafouch/opinionated.json' with { type: 'json' }
import { createTargetReader } from '../src/project/target.ts'
import type { Config, Rule } from '../src/rules/config.ts'
import {
  describeRefusals,
  judge,
  type Refusal
} from '../src/rules/find-refusals.ts'
import { loadRules } from '../src/rules/load-rules.ts'
import { createTestFolder, writeFiles } from './helpers/temporary-folder.ts'

const LIST = 'viclafouch/opinionated@latest'
const COMPANY_LIST = '@acme/plutot-config'

const SHORTEST_REASON = 20
const DATED = [
  /\d\s*(?:%|x\b|[kmg]i?b\b|(?:kilo|mega)?bytes|[nµm]s\b|(?:milli)?seconds|times|frames|stars|downloads)|\d\s+s\b/iu,
  /(?<!-)\b(?:alpha|beta|experimental|in preview|release candidate)\b(?! from \d{4})/iu
]
const TEXT_SCHEMA = z.string().min(1)
const RULE_SCHEMA = z.strictObject({
  use: TEXT_SCHEMA,
  builtIn: z.literal(true).optional(),
  needs: z
    .strictObject({
      node: TEXT_SCHEMA.optional(),
      browsers: z
        .strictObject({
          chrome: TEXT_SCHEMA,
          firefox: TEXT_SCHEMA,
          safari: TEXT_SCHEMA
        })
        .optional()
    })
    .optional(),
  otherwise: TEXT_SCHEMA.optional(),
  allowFrom: z.array(TEXT_SCHEMA).optional(),
  why: z.string().min(SHORTEST_REASON),
  source: z.url({ protocol: /^https$/u })
})

const createDependencies = (names: Iterable<string>) => {
  return [...names].map((name) => {
    return { alias: name, name, workspace: '.', specifier: '1' }
  })
}

const listNames = (dependencies: readonly { name: string }[]) => {
  return dependencies.map(({ name }) => {
    return name
  })
}

const listAdvisedWords = ({ rule: { use = '' } }: Refusal) => {
  return use.split(/[\s,]+/u)
}

const readNewest = createTargetReader('/', {
  node: '26',
  browsers: 'baseline 2026'
})
const readOldest = createTargetReader('/', {
  node: '18',
  browsers: 'baseline 2020'
})

const createProject = (config: unknown) => {
  const project = createTestFolder()
  writeFileSync(
    join(project, 'plutot.config.mjs'),
    `export default ${JSON.stringify(config)}`
  )

  return project
}

const createCompanyProject = () => {
  return createProject({
    extends: ['recommended', COMPANY_LIST],
    rules: { ky: 'allow' }
  } satisfies Config)
}

describe(loadRules, () => {
  it('completes one field of an extended rule, and lifts another rule', async () => {
    const project = createProject({
      extends: ['recommended', 'viclafouch/opinionated'],
      rules: { moment: { allowIn: ['apps/old'] }, sass: 'allow' }
    } satisfies Config)
    const { rules } = await loadRules(project)

    expect(rules.get('moment')).toStrictEqual({
      ...recommended.rules.moment,
      ...opinionated.rules.moment,
      allowIn: ['apps/old']
    })
    expect(rules.get('sass')).toBe('allow')
  })

  it('forgets what the old replacement needed when a rule names another one', async () => {
    const project = createProject({
      extends: ['recommended'],
      rules: { moment: { use: 'our own dates' } }
    } satisfies Config)
    const { rules } = await loadRules(project)

    expect(rules.get('moment')).toStrictEqual({
      use: 'our own dates',
      why: recommended.rules.moment.why,
      source: recommended.rules.moment.source
    })
  })

  it('keeps the last answer of a remote list for a cut network', async () => {
    const project = createProject({ extends: [LIST] } satisfies Config)
    mkdirSync(join(project, 'node_modules'))
    const fetchList = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ rules: { moment: { use: 'A' } } }))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
    vi.stubGlobal('fetch', fetchList)
    const { rules: online } = await loadRules(project)
    const { rules: offline } = await loadRules(project)

    expect(online.get('moment')).toStrictEqual({ use: 'A' })
    expect(offline).toStrictEqual(online)
    expect(fetchList).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/viclafouch/plutot/main/rules/viclafouch/opinionated.json',
      expect.objectContaining({ redirect: 'error' })
    )
  })

  it.each([
    [{ rules: { moment: { uses: 'Temporal' } } }, 'the rule of "moment"'],
    [{ rules: { moment: 'Temporal' } }, 'the rule of "moment"'],
    [
      { rule: {} },
      'has no field "rule": it takes allowOnly, extends and rules'
    ],
    [{ extends: ['strict'] }, 'cannot find the list "strict"'],
    [{ extends: ['acme/rules'] }, "such as '@acme/plutot-config'"],
    [{ extends: ['https://a.com/list.json'] }, 'cannot extend "https:'],
    [{ extends: 'recommended' }, '"extends" must be a list'],
    [{ rules: { 'eslint-*': 'allow' } }, '"eslint-*" is not a package name'],
    [{ allowOnly: 'zod' }, '"allowOnly" must be a list'],
    [{ allowOnly: ['eslint-*'] }, '"eslint-*" is not a package name'],
    [{ rules: { ms: 'off' } }, "must be 'allow'"],
    [{ rules: { ms: { allowIn: 'apps/web' } } }, 'a list of folders'],
    [{ rules: { ms: { use: 1 } } }, 'needs a text in "use"'],
    [{ rules: { ms: { builtIn: 'yes' } } }, 'needs true or false'],
    [{ rules: { ms: { allowFrom: ['https://a.com'] } } }, 'a list of hosts'],
    [
      { rules: { moment: { needs: { node: 'latest' } } } },
      'the rule of "moment"'
    ],
    [
      { rules: { moment: { needs: { browsers: { ie: '11' } } } } },
      'the rule of "moment"'
    ]
  ])('says what is wrong in %j', async (config, message) => {
    await expect(loadRules(createProject(config))).rejects.toThrow(message)
  })
})

describe('the list of a company', () => {
  it('comes from a package, over the lists before it and under the rules of the project', async () => {
    const project = createCompanyProject()
    writeFiles(project, {
      [`node_modules/${COMPANY_LIST}/package.json`]:
        '{ "exports": "./rules.json" }',
      [`node_modules/${COMPANY_LIST}/rules.json`]: JSON.stringify({
        rules: { moment: { use: '@acme/dates' }, 'left-pad': 'allow', ky: {} }
      })
    })
    const { rules } = await loadRules(project)

    expect(rules.get('moment')).toMatchObject({ use: '@acme/dates' })
    expect(rules.get('left-pad')).toBe('allow')
    expect(rules.get('ky')).toBe('allow')
    expect(rules.get('request')).toStrictEqual(recommended.rules.request)
  })

  it('comes in without a word in allowOnly', async () => {
    const { approved } = await loadRules(
      createProject({
        extends: ['recommended', COMPANY_LIST],
        allowOnly: []
      } satisfies Config),
      { isInstall: true, warn: vi.fn<(message: string) => void>() }
    )

    expect(approved).toStrictEqual(new Set(['plutot', COMPANY_LIST]))
  })

  it('blocks no install when it is missing, and says so', async () => {
    const warn = vi.fn<(message: string) => void>()
    const project = createCompanyProject()
    const { rules } = await loadRules(project, {
      isInstall: true,
      warn
    })

    expect(rules.get('request')).toStrictEqual(recommended.rules.request)
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`did not follow "${COMPANY_LIST}"`)
    )
  })

  it.each([
    {
      title: 'names no file',
      manifest: '{ "exports": { "import": "./rules.json" } }',
      list: '{ "rules": {} }',
      message: 'must name a JSON file'
    },
    {
      title: 'is no JSON',
      manifest: '{ "exports": "./rules.json" }',
      list: '{ "rules": {}, }',
      message: `cannot read the list "${COMPANY_LIST}": it is no JSON`
    }
  ])(
    'says what is wrong when it $title',
    async ({ manifest, list, message }) => {
      const project = createCompanyProject()
      writeFiles(project, {
        [`node_modules/${COMPANY_LIST}/package.json`]: manifest,
        [`node_modules/${COMPANY_LIST}/rules.json`]: list
      })

      await expect(loadRules(project, { isInstall: true })).rejects.toThrow(
        message
      )
    }
  )
})

describe('the latest list', () => {
  it.each([
    ['holds no rules', Response.json({ moment: {} })],
    ['is missing', new Response('', { status: 404 })]
  ])(
    'gives way to the one of the package when it %s',
    async (_title, answer) => {
      vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(answer))
      const { rules } = await loadRules(createProject({ extends: [LIST] }))

      expect(rules.get('moment')).toStrictEqual(opinionated.rules.moment)
    }
  )
})

describe(judge, () => {
  it('lets one package of a refused scope in', () => {
    const rules = new Map<string, Rule | 'allow'>([
      ['@radix-ui/*', { use: '@base-ui/react' }],
      ['@radix-ui/react-slot', 'allow']
    ])
    const { refusals } = judge(
      createDependencies(['@radix-ui/react-slot', '@radix-ui/react-dialog']),
      { rules },
      readNewest
    )

    expect(listNames(refusals)).toStrictEqual(['@radix-ui/react-dialog'])
  })

  it('waits for the Node.js and the browsers that the replacement needs', () => {
    const needs = { node: '22.21 || 24.10', browsers: { chrome: '120' } }
    const rules = new Map<string, Rule>([
      ['dotenv', { use: 'node --env-file', needs }],
      ['moment', { use: 'Temporal', needs, otherwise: 'date-fns' }]
    ])
    const dependencies = createDependencies(rules.keys())
    const before = judge(dependencies, { rules }, readOldest)
    const after = judge(dependencies, { rules }, readNewest)

    expect(listNames(before.later)).toStrictEqual(['dotenv'])
    expect(before.refusals).toMatchObject([
      {
        name: 'moment',
        rule: {
          use: 'date-fns, as Temporal needs Node.js 22.21 or 24.10 and Chrome 120'
        }
      }
    ])
    expect(after.later).toStrictEqual([])
    expect(after.refusals).toMatchObject([
      { name: 'dotenv', rule: { use: 'node --env-file' } },
      { name: 'moment', rule: { use: 'Temporal' } }
    ])
  })

  it.each([
    ['https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz', 0],
    ['https://a.com/cdn.sheetjs.com/xlsx.tgz', 1],
    ['https://cdn.sheetjs.com.a.com/xlsx.tgz', 1],
    ['', 1]
  ])('takes the xlsx of "%s", or not', (address, count) => {
    const { refusals } = judge(
      [
        {
          alias: 'xlsx',
          name: 'xlsx',
          workspace: '.',
          specifier: '',
          address
        }
      ],
      { rules: new Map([['xlsx', recommended.rules.xlsx]]) },
      readNewest
    )

    expect(refusals).toHaveLength(count)
  })

  it.each([
    ['apps/web', 'apps/web', 0],
    ['./apps/web/', 'apps/web', 0],
    ['apps/*', 'apps/web', 0],
    ['./apps/**', 'apps/web/nested', 0],
    ['.', '.', 0],
    ['apps/web', 'apps/website', 1],
    ['apps/*', 'apps', 1]
  ])('reads allowIn %s in %s', (pattern, workspace, count) => {
    const { refusals } = judge(
      [{ alias: 'moment', name: 'moment', workspace, specifier: '2' }],
      { rules: new Map([['moment', { allowIn: [pattern] }]]) },
      readNewest
    )

    expect(refusals).toHaveLength(count)
  })

  it('says once what several workspaces share', () => {
    const text = describeRefusals(
      ['apps/web', 'apps/api'].map((workspace) => {
        return {
          alias: 'moment',
          name: 'moment',
          workspace,
          specifier: '1',
          rule: { use: 'Temporal' }
        }
      })
    )

    expect(text).toContain('✗ moment (apps/web, apps/api) is not used')
  })

  it('prints no control character of a list', () => {
    const text = describeRefusals([
      {
        alias: 'moment',
        name: 'moment',
        workspace: '.',
        specifier: '2',
        rule: { use: 'Temporal\u001B[2J', why: 'safe\u202Etxt' }
      }
    ])

    expect(text).toContain('Temporal [2J')
    expect(text).toContain('safe txt')
  })
})

describe('the lists of the package', () => {
  it('never let an opinion lift a fact', async () => {
    const { rules } = await loadRules(
      createProject({ extends: ['recommended', 'viclafouch/opinionated'] })
    )
    const facts = createDependencies(Object.keys(recommended.rules))
    const alone = judge(
      facts,
      { rules: new Map<string, Rule>(Object.entries(recommended.rules)) },
      readOldest
    )
    const together = judge(facts, { rules }, readOldest)

    expect(listNames(together.refusals)).toStrictEqual(
      expect.arrayContaining(listNames(alone.refusals))
    )
  })

  it('leave React Native what its engine does not have', () => {
    const project = createTestFolder({
      'package.json': '{"dependencies":{"react-native":"0.86.0"}}'
    })
    const { refusals, later } = judge(
      createDependencies([
        '@js-temporal/polyfill',
        'moment',
        'request',
        'url-parse'
      ]),
      { rules: new Map<string, Rule>(Object.entries(recommended.rules)) },
      createTargetReader(project, { node: '26' })
    )

    expect(listNames(later)).toStrictEqual([
      '@js-temporal/polyfill',
      'url-parse'
    ])
    expect(refusals).toMatchObject([
      {
        name: 'moment',
        rule: {
          use: 'date-fns, as Temporal needs Node.js 26, Chrome 144, Firefox 139 and Safari 27.3'
        }
      },
      { name: 'request', rule: { use: 'fetch' } }
    ])
  })

  it.each([
    { list: recommended, name: 'recommended' },
    { list: opinionated, name: 'opinionated' }
  ])('explain every rule of $name, in alphabetical order', ({ list }) => {
    const names = Object.keys(list.rules)

    expect(names).toStrictEqual(names.toSorted())
    expect(
      z.record(z.string(), RULE_SCHEMA).safeParse(list.rules).success
    ).toBe(true)
  })

  it.each([
    { list: recommended, name: 'recommended' },
    { list: opinionated, name: 'opinionated' }
  ])(
    'give no measure and no status that the next release makes false, in $name',
    ({ list }) => {
      const dated = Object.entries<Rule>(list.rules).filter(
        ([, { use = '', otherwise = '', why = '' }]) => {
          const text = [use, otherwise, why].join(' ')

          return DATED.some((pattern) => {
            return pattern.test(text)
          })
        }
      )

      expect(
        dated.map(([name]) => {
          return name
        })
      ).toStrictEqual([])
    }
  )

  it.each([
    ['the newest', readNewest],
    ['the oldest', readOldest]
  ])(
    'never advise a package that they refuse, on %s platforms',
    async (_title, readTarget) => {
      const { rules } = await loadRules(
        createProject({ extends: ['recommended', 'viclafouch/opinionated'] })
      )
      const { refusals } = judge(
        createDependencies(rules.keys()),
        { rules },
        readTarget
      )
      const refused = new Set(listNames(refusals))
      const advice = refusals.flatMap(listAdvisedWords)

      expect(
        advice.filter((word) => {
          return refused.has(word)
        })
      ).toStrictEqual([])
    }
  )
})
