import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import recommended from '../rules/recommended.json' with { type: 'json' }
import { createTargetReader } from '../src/project/target.ts'
import type {
  Config,
  Permission,
  Replacement,
  Rule
} from '../src/rules/config.ts'
import {
  describeRefusals,
  judge,
  type Refusal
} from '../src/rules/find-refusals.ts'
import { loadRules } from '../src/rules/load-rules.ts'
import { parseList } from '../src/rules/parse-config.ts'
import { addRules, type RuleBook } from '../src/rules/rule-book.ts'
import { createTestFolder, writeFiles } from './helpers/temporary-folder.ts'

const COMPANY_LIST = '@acme/plutot-config'

const SHORTEST_REASON = 20
const DATED = [
  /\d\s*(?:%|x\b|[kmg]i?b\b|(?:kilo|mega)?bytes|[nµm]s\b|(?:milli)?seconds|times|frames|stars|downloads)|\d\s+s\b/iu,
  /(?<!-)\b(?:alpha|beta|experimental|in preview|release candidate)\b(?! from \d{4})/iu
]
const TEXT_SCHEMA = z.string().min(1)
const RULE_SCHEMA = z.strictObject({
  with: TEXT_SCHEMA,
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

const FACTS = new Map(parseList(JSON.stringify(recommended), 'recommended'))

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
    extends: [COMPANY_LIST],
    allow: ['ky']
  } satisfies Config)
}

describe(loadRules, () => {
  it('follows the facts with an empty config, and none when they are off', async () => {
    const { rules } = await loadRules(createProject({}))
    const { rules: none } = await loadRules(
      createProject({ recommended: false } satisfies Config)
    )

    expect(rules).toStrictEqual(FACTS)
    expect(none).toStrictEqual(new Map())
  })

  it('leave out a package that the repository itself holds, unless its own config names it', async () => {
    const files = {
      'package.json': '{ "workspaces": ["packages/*"] }',
      'packages/moment/package.json': '{ "name": "moment" }',
      'packages/request/package.json': '{ "name": "request" }'
    }
    const project = createProject({
      block: { request: 'We are leaving our own copy.' }
    } satisfies Config)
    writeFiles(project, files)
    const { rules } = await loadRules(project)

    expect(rules.has('moment')).toBe(false)
    expect(rules.get('request')).toStrictEqual({
      why: 'We are leaving our own copy.'
    })
    expect(rules.has('left-pad')).toBe(true)
  })

  it('hold in a project whose workspaces it cannot read', async () => {
    const project = createProject({})
    writeFiles(project, { 'pnpm-workspace.yaml': 'packages: [apps/*' })
    const { rules } = await loadRules(project)

    expect(rules).toStrictEqual(FACTS)
  })

  it('reads the three verbs, over the facts', async () => {
    const { rules } = await loadRules(
      createProject({
        replace: {
          axios: 'fetch',
          moment: { with: 'our own dates' },
          prisma: { with: 'drizzle-orm', why: 'Our schema is in Drizzle.' }
        },
        block: { request: 'We are leaving it.' },
        allow: ['tsx', { name: 'ts-node', why: 'NestJS needs it.' }]
      } satisfies Config)
    )

    expect(Object.fromEntries(rules)).toMatchObject({
      axios: { use: 'fetch' },
      prisma: { use: 'drizzle-orm', why: 'Our schema is in Drizzle.' },
      tsx: { isAllowed: true },
      'ts-node': { isAllowed: true, why: 'NestJS needs it.' }
    })
    expect(rules.get('moment')).toStrictEqual({
      use: 'our own dates',
      why: recommended.replace.moment.why,
      source: recommended.replace.moment.source
    })
    expect(rules.get('request')).toStrictEqual({ why: 'We are leaving it.' })
  })

  it('keeps the last answer of the latest facts for a cut network', async () => {
    const project = createProject({ recommended: 'latest' } satisfies Config)
    mkdirSync(join(project, 'node_modules'))
    const fetchList = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ replace: { moment: 'A' } }))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
    vi.stubGlobal('fetch', fetchList)
    const { rules: online } = await loadRules(project)
    const { rules: offline } = await loadRules(project)

    expect(online).toStrictEqual(new Map([['moment', { use: 'A' }]]))
    expect(offline).toStrictEqual(online)
    expect(fetchList).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/viclafouch/plutot/main/rules/recommended.json',
      expect.objectContaining({ redirect: 'error' })
    )
  })

  it.each([
    [{ rules: {} }, 'has no field "rules": it takes replace, block, allow'],
    [{ replace: ['axios'] }, '"replace" must be an object'],
    [{ replace: { ms: 1 } }, 'the replacement of "ms" must be a text'],
    [{ replace: { ms: { use: 'a' } } }, 'has no field "use"'],
    [{ replace: { ms: { why: 'a' } } }, 'needs a text in "with"'],
    [{ replace: { ms: { with: 'a', why: 1 } } }, 'needs a text in "why"'],
    [{ replace: { ms: { with: 'a', builtIn: 'yes' } } }, 'true or false'],
    [
      { replace: { ms: { with: 'a', allowFrom: ['https://a.com'] } } },
      'a list of hosts'
    ],
    [
      { replace: { ms: { with: 'a', needs: { node: 'latest' } } } },
      'needs versions'
    ],
    [
      { replace: { ms: { with: 'a', needs: { browsers: { ie: '11' } } } } },
      'needs versions'
    ],
    [{ replace: { 'eslint-*': 'a' } }, '"eslint-*" is not a package name'],
    [{ block: ['lodash'] }, '"block" must be an object'],
    [{ allow: 'zod' }, '"allow" must be a list'],
    [{ allow: ['eslint-*'] }, '"eslint-*" is not a package name'],
    [{ allow: [1] }, '"allow" takes names, or objects'],
    [{ allow: [{ name: 'zod' }] }, 'say why "zod" is in "allow"'],
    [{ allow: [{ name: 'zod', use: 'a' }] }, 'has no field "use"'],
    [
      { replace: { zod: 'a' }, allow: ['zod'] },
      '"zod" is in "replace" and in "allow". Keep one.'
    ],
    [{ newPackages: 'block' }, `"newPackages" is 'allow' or 'ask'`],
    [{ recommended: 'yes' }, '"recommended" is true, false or'],
    [{ overrides: {} }, '"overrides" must be a list'],
    [{ overrides: [{ workspaces: [] }] }, 'a list of folders'],
    [{ replace: { ms: ' ' } }, 'is empty'],
    [{ replace: { ms: 'off' } }, 'put its name in "allow"'],
    [{ replace: { ms: { with: 'off' } } }, 'put its name in "allow"'],
    [{ block: { ms: ' ' } }, 'say why "ms" is in "block"'],
    [{ overrides: [{ allow: ['zod'] }] }, 'a list of folders in "workspaces"'],
    [
      { overrides: [{ workspaces: ['a'], extends: [] }] },
      'one has no field "extends"'
    ],
    [{ extends: ['recommended'] }, 'without being asked'],
    [{ extends: ['recommended@latest'] }, "recommended: 'latest'"],
    [{ extends: [{}] }, 'the names of packages'],
    [{ extends: ['strict'] }, 'cannot find the list "strict"'],
    [{ extends: ['acme/rules'] }, "such as '@acme/plutot-config'"],
    [{ extends: ['https://a.com/list.json'] }, 'cannot extend "https:'],
    [{ extends: '@acme/rules' }, '"extends" must be a list']
  ])('says what is wrong in %j', async (config, message) => {
    await expect(loadRules(createProject(config))).rejects.toThrow(message)
  })
})

describe('the folders of an override', () => {
  it.each(['apps/w*', 'apps/{web,api}', '**/web', '/apps/web', '../web'])(
    'are not %s',
    async (pattern) => {
      const project = createProject({ overrides: [{ workspaces: [pattern] }] })

      await expect(loadRules(project)).rejects.toThrow(
        `"${pattern}" is not a folder`
      )
    }
  )
})

describe('the list of a company', () => {
  it('comes from a package, over the facts and under the project', async () => {
    const project = createCompanyProject()
    writeFiles(project, {
      [`node_modules/${COMPANY_LIST}/package.json`]:
        '{ "exports": "./rules.json" }',
      [`node_modules/${COMPANY_LIST}/rules.json`]: JSON.stringify({
        replace: { moment: '@acme/dates' },
        block: { ky: 'We have our own client.' },
        allow: ['left-pad']
      })
    })
    const { rules } = await loadRules(project)

    expect(rules.get('moment')).toMatchObject({ use: '@acme/dates' })
    expect(rules.get('left-pad')).toStrictEqual({ isAllowed: true })
    expect(rules.get('ky')).toStrictEqual({ isAllowed: true })
    expect(rules.get('request')).toStrictEqual(FACTS.get('request'))
  })

  it('needs no approval of its own', async () => {
    const book = await loadRules(
      createProject({
        extends: [COMPANY_LIST],
        newPackages: 'ask'
      } satisfies Config),
      { isInstall: true, warn: vi.fn<(message: string) => void>() }
    )

    const { refusals } = judge(
      createDependencies(['plutot', COMPANY_LIST, 'zod']),
      book,
      readNewest
    )

    expect(listNames(refusals)).toStrictEqual(['zod'])
  })

  it('blocks no install when it is missing, and says so', async () => {
    const warn = vi.fn<(message: string) => void>()
    const { rules } = await loadRules(createCompanyProject(), {
      isInstall: true,
      warn
    })

    expect(rules.get('request')).toStrictEqual(FACTS.get('request'))
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`did not follow "${COMPANY_LIST}"`)
    )
  })

  it.each([
    {
      title: 'names no file',
      manifest: '{ "exports": { "import": "./rules.json" } }',
      list: '{ "allow": [] }',
      message: 'must name a JSON file'
    },
    {
      title: 'is no JSON',
      manifest: '{ "exports": "./rules.json" }',
      list: '{ "allow": [], }',
      message: `cannot read the list "${COMPANY_LIST}": it is no JSON`
    },
    {
      title: 'has none of the verbs',
      manifest: '{ "exports": "./rules.json" }',
      list: '{ "rules": {} }',
      message: `${COMPANY_LIST}: a list takes replace, block and allow`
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

describe('the latest facts', () => {
  it.each([
    ['hold no verb', Response.json({ moment: {} })],
    ['are missing', new Response('', { status: 404 })]
  ])(
    'give way to those of the package when they %s',
    async (_title, answer) => {
      vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(answer))
      const { rules } = await loadRules(
        createProject({ recommended: 'latest' })
      )

      expect(rules).toStrictEqual(FACTS)
    }
  )
})

describe(judge, () => {
  it('lets one package of a refused scope in', () => {
    const rules = new Map<string, Rule | Permission>([
      ['@radix-ui/*', { use: '@base-ui/react' }],
      ['@radix-ui/react-slot', { isAllowed: true }]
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
          use: 'date-fns (from Node.js 22.21 or 24.10 and Chrome 120: Temporal)'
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
      { rules: FACTS },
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
    ['*', 'apps/web', 0],
    ['./*', 'apps/web', 0],
    ['**', '.', 0],
    ['apps/web', 'apps/website', 1],
    ['apps/*', 'apps', 1]
  ])('reads an override of %s in %s', (pattern, workspace, count) => {
    const book: RuleBook = {
      rules: new Map([['moment', { use: 'Temporal' }]]),
      overrides: [
        { workspaces: [pattern], rules: [['moment', { isAllowed: true }]] }
      ]
    }
    const { refusals } = judge(
      [{ alias: 'moment', name: 'moment', workspace, specifier: '2' }],
      book,
      readNewest
    )

    expect(refusals).toHaveLength(count)
  })

  it('names the workspaces where the package may go, and those alone', () => {
    const book: RuleBook = {
      rules: new Map([
        ['@a/*', { why: 'Old.' }],
        ['@a/c', { why: 'Old.' }]
      ]),
      workspaces: ['.', 'apps/api', 'apps/web'],
      overrides: [
        { workspaces: ['apps/*'], rules: [['@a/*', { isAllowed: true }]] },
        { workspaces: ['apps/web'], rules: [['@a/b', { why: 'Not here.' }]] }
      ]
    }
    const { refusals } = judge(
      createDependencies(['@a/b', '@a/c']),
      book,
      readNewest
    )

    expect(refusals).toMatchObject([
      { name: '@a/b', allowedIn: [{ workspace: 'apps/api' }] },
      { name: '@a/c', allowedIn: [] }
    ])
  })

  it('forgets the reason of a block that a replacement takes over', () => {
    const rules = addRules(new Map([['lodash', { why: 'Write it.' }]]), [
      ['lodash', { use: 'es-toolkit' }]
    ])

    expect(rules.get('lodash')).toStrictEqual({ use: 'es-toolkit' })
  })

  it('refuses in one workspace alone what its override blocks', () => {
    const book: RuleBook = {
      rules: new Map(),
      overrides: [
        { workspaces: ['apps/web'], rules: [['@a/*', { why: 'Not here.' }]] }
      ]
    }
    const { refusals } = judge(
      ['apps/web', 'apps/api'].map((workspace) => {
        return { alias: '@a/b', name: '@a/b', workspace, specifier: '1' }
      }),
      book,
      readNewest
    )

    expect(refusals).toMatchObject([
      { workspace: 'apps/web', rule: { why: 'Not here.' } }
    ])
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

describe('the facts of the package', () => {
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
      { rules: FACTS },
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
          use: 'date-fns (from Node.js 26, Chrome 144, Firefox 139 and Safari 27.3: Temporal)'
        }
      },
      { name: 'request', rule: { use: 'fetch' } }
    ])
  })

  it('are all explained, in alphabetical order', () => {
    const names = Object.keys(recommended.replace)

    expect(names).toStrictEqual(names.toSorted())
    expect(
      z.record(z.string(), RULE_SCHEMA).safeParse(recommended.replace).success
    ).toBe(true)
  })

  it('give no measure and no status that the next release makes false', () => {
    const dated = Object.entries<Replacement>(recommended.replace).filter(
      ([, { with: use, otherwise = '', why = '' }]) => {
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
  })

  it.each([
    ['the newest', readNewest],
    ['the oldest', readOldest]
  ])(
    'never advise a package that they refuse, on %s platforms',
    (_title, readTarget) => {
      const { refusals } = judge(
        createDependencies(FACTS.keys()),
        { rules: FACTS },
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
