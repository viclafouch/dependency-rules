import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import recommended from '../rules/recommended.json' with { type: 'json' }
import opinionated from '../rules/viclafouch/opinionated.json' with { type: 'json' }
import { BROWSER_NAMES, type BrowserName } from '../src/project/needs.ts'
import { createTargetReader } from '../src/project/target.ts'
import {
  compareVersions,
  OLDEST_VERSION,
  parseVersion
} from '../src/project/version.ts'
import type { Rule } from '../src/rules/config.ts'
import { createTestFolder } from './helpers/temporary-folder.ts'

const DAY = new Date('2026-12-29')
const NAMES_OF_BROWSER = {
  chrome: ['chrome', 'chrome_android', 'edge'],
  firefox: ['firefox', 'firefox_android'],
  safari: ['safari', 'safari_ios']
} as const satisfies Record<BrowserName, readonly string[]>
const FEATURES = {
  ':focus-visible': 'focus-visible',
  '@container': 'container-queries',
  '<dialog>, opened with showModal()': 'dialog',
  BroadcastChannel: 'broadcast-channel',
  'CSS nesting': 'nesting',
  'Intl.DisplayNames': 'intl-display-names',
  'Intl.DurationFormat': 'intl-duration-format',
  'Intl.ListFormat': 'intl-list-format',
  'Intl.Locale': 'intl-locale-info',
  'Intl.RelativeTimeFormat': 'intl-relative-time-format',
  'Object.groupBy()': 'array-group',
  'RegExp.escape()': 'regexp-escape',
  fetch: 'abortsignal-timeout',
  'field-sizing: content': 'field-sizing',
  'loading="lazy"': 'loading-lazy',
  'navigator.clipboard.writeText()': 'async-clipboard',
  'overflow: hidden, with scrollbar-gutter: stable': 'scrollbar-gutter',
  'scrollbar-color and scrollbar-width': 'scrollbar-color',
  'the popover attribute and CSS anchor positioning': 'anchor-positioning',
  'Intl.Segmenter': 'intl-segmenter',
  'ReadableStream and WritableStream': 'async-iterable-streams',
  'CSS scroll-driven animations': 'scroll-driven-animations',
  Temporal: 'temporal',
  URL: 'url',
  'URL.canParse()': 'url-canparse',
  URLPattern: 'urlpattern',
  'randomBytes from node:crypto, or crypto.getRandomValues()':
    'web-cryptography',
  'anchor-name and position-anchor': 'anchor-positioning',
  'native CSS': 'nesting',
  'scroll-behavior: smooth': 'scroll-behavior',
  'structuredClone()': 'structured-clone',
  ResizeObserver: 'resize-observer',
  'TextEncoder and TextDecoder': 'text-encoding',
  'new CSSStyleSheet() and adoptedStyleSheets': 'constructed-stylesheets',
  'the Web Animations API': 'web-animations',
  'the aspect classes of Tailwind CSS': 'aspect-ratio',
  'the <dialog> element': 'dialog',
  'the inert attribute': 'inert',
  'the popover attribute': 'popover'
} as const satisfies Record<string, string>
const BROWSERS_WITH_RANDOM_UUID = {
  chrome: '92',
  firefox: '95',
  safari: '15.4'
}
const BROWSERS_WITH_UNITS = { chrome: '77', firefox: '79', safari: '14.5' }
const BROWSERS_WITH_PLURAL_RANGES = {
  chrome: '106',
  firefox: '116',
  safari: '15.4'
}
const BROWSERS_WITH_SEARCH_PARAMS = {
  chrome: '49',
  firefox: '29',
  safari: '10.3'
}
const BROWSERS_WITH_EVENT_TARGET = { chrome: '79', firefox: '59', safari: '14' }
const BROWSERS_WITH_DOM_EXCEPTION = {
  chrome: '79',
  firefox: '37',
  safari: '10.3'
}
const BROWSERS_WITH_ENCODERS = { chrome: '94', firefox: '130', safari: '26' }
const BROWSERS_OF_BASE_UI = { chrome: '111', firefox: '113', safari: '16.4' }
const BROWSERS_OF_TAILWIND_4 = { chrome: '111', firefox: '128', safari: '16.4' }
const DATA_SCHEMA = z.object({
  features: z.record(
    z.string(),
    z.object({
      status: z.object({ support: z.record(z.string(), z.string()) }).optional()
    })
  )
})
const { features } = DATA_SCHEMA.parse(
  JSON.parse(
    readFileSync(new URL(import.meta.resolve('web-features/data.json')), 'utf8')
  )
)

const readTarget = (
  files: Readonly<Record<string, string>>,
  asked: Parameters<typeof createTargetReader>[1] = {}
) => {
  vi.useFakeTimers({ now: DAY })
  const folder = createTestFolder(files)
  const target = createTargetReader(folder, asked)('apps/web')
  vi.useRealTimers()

  return target.label
}

const readNewest = (versions: readonly (string | undefined)[]) => {
  return versions
    .map((text = '') => {
      return { text, version: parseVersion(text, 0) ?? OLDEST_VERSION }
    })
    .toSorted((first, second) => {
      return compareVersions(second.version, first.version)
    })
    .at(0)?.text
}

const readSupport = (feature: string) => {
  const support = features[feature]?.status?.support ?? {}

  return Object.fromEntries(
    BROWSER_NAMES.map((name) => {
      return [
        name,
        readNewest(
          NAMES_OF_BROWSER[name].map((key) => {
            return support[key]
          })
        )
      ]
    })
  )
}

const OFFICIAL_BROWSERS = new Map([
  ...Object.entries(FEATURES).map(([use, feature]) => {
    return [use, readSupport(feature)] as const
  }),
  ['crypto.randomUUID()', BROWSERS_WITH_RANDOM_UUID] as const,
  ['Intl.NumberFormat', BROWSERS_WITH_UNITS] as const,
  ['Intl.PluralRules', BROWSERS_WITH_PLURAL_RANGES] as const,
  ['the @container classes of Tailwind CSS 4', BROWSERS_OF_TAILWIND_4] as const,
  ['tw-animate-css', BROWSERS_OF_TAILWIND_4] as const,
  ['URL and URLSearchParams', BROWSERS_WITH_SEARCH_PARAMS] as const,
  ['URLSearchParams', BROWSERS_WITH_SEARCH_PARAMS] as const,
  ['EventTarget', BROWSERS_WITH_EVENT_TARGET] as const,
  ['DOMException', BROWSERS_WITH_DOM_EXCEPTION] as const,
  ['mediabunny', BROWSERS_WITH_ENCODERS] as const,
  ['@base-ui/react', BROWSERS_OF_BASE_UI] as const,
  ['the Autocomplete of @base-ui/react', BROWSERS_OF_BASE_UI] as const
])

describe(createTargetReader, () => {
  it.each([
    [
      'the oldest version of `engines`',
      { 'package.json': '{"engines":{"node":"^22.18.0 || >=24"}}' },
      'Node.js 22.18,'
    ],
    [
      'the workspace before the root',
      {
        'package.json': '{"engines":{"node":"26.x"}}',
        'apps/web/package.json': '{"engines":{"node":">=20.19 <23"}}'
      },
      'Node.js 20.19,'
    ],
    [
      '`devEngines`',
      {
        'package.json':
          '{"devEngines":{"runtime":[{"name":"bun"},{"name":"node","version":"^24.4"}]}}'
      },
      'Node.js 24.4,'
    ],
    ['.nvmrc', { '.nvmrc': '# since 2024\nv24\n' }, 'Node.js 24,'],
    [
      'the first version of an open range',
      { 'package.json': '{"engines":{"node":">=22"}}' },
      'Node.js 22.0,'
    ],
    [
      'the first version that a caret lets in',
      { 'package.json': '{"engines":{"node":"^22 || >=24"}}' },
      'Node.js 22.0,'
    ],
    [
      'the latest version of a line',
      { 'package.json': '{"engines":{"node":"22.x"}}' },
      'Node.js 22,'
    ],
    [
      'the latest version of a line after an equals sign',
      { 'package.json': '{"engines":{"node":"=22"}}' },
      'Node.js 22,'
    ],
    ['the name of a line', { '.nvmrc': 'lts/hydrogen' }, 'Node.js 18,'],
    [
      'a range with no oldest version',
      { 'package.json': '{"engines":{"node":"<23"}}' },
      'Node.js 0.0,'
    ],
    [
      'the Node.js that runs, when nothing names one',
      { '.nvmrc': 'lts/*' },
      `Node.js ${process.versions.node.split('.', 2).join('.')} (the one that runs here, since there is no \`engines.node\`),`
    ],
    [
      'browsers by their version',
      { '.browserslistrc': '# ours\nchrome >= 120\nios_saf 17.2, edge 118' },
      ', Chrome 118, Safari 17.2'
    ],
    [
      'the browsers of a year',
      { 'package.json': '{"browserslist":"baseline 2024"}' },
      ', Chrome 130, Firefox 132, Safari 18.2'
    ],
    [
      'a query of browserslist, with no browserslist in the project',
      { '.browserslistrc': 'last 1 chrome version\nnot dead' },
      ', Chrome '
    ],
    [
      'the browsers of production',
      {
        'package.json':
          '{"browserslist":{"production":["ie 11"],"development":["chrome 150"]}}'
      },
      ', Internet Explorer'
    ],
    [
      'a production section',
      {
        browserslist: '[development]\nchrome 150\n[production]\nchrome 111\n'
      },
      ', Chrome 111'
    ],
    [
      'a query that only the browserslist of the project knows',
      {
        'package.json': '{"browserslist":["last 3 moons"]}',
        'node_modules/browserslist/index.js':
          "module.exports = () => ['chrome 143', 'ios_saf 17.2-17.3', 'op_mini all']"
      },
      ', Chrome 143, Safari 17.2'
    ],
    [
      'every browser of a line with `or`',
      { '.browserslistrc': 'chrome 144 or safari 12' },
      ', Chrome 144, Safari 12'
    ],
    [
      'old browsers beside a query',
      { '.browserslistrc': 'chrome 60\nsafari 11\nnot dead' },
      ', Chrome 60, Safari 11'
    ],
    [
      'Internet Explorer in a query that names it',
      { '.browserslistrc': 'last 2 ie versions, chrome 100' },
      ', Internet Explorer'
    ],
    [
      'no Internet Explorer in a query that does not name it',
      { '.browserslistrc': 'last 2 versions' },
      ', Chrome '
    ],
    [
      'the defaults section',
      { 'package.json': '{"browserslist":{"defaults":["chrome 60"]}}' },
      ', Chrome 60'
    ],
    [
      'Internet Explorer in a shared config',
      {
        '.browserslistrc': 'extends browserslist-config-acme',
        'node_modules/browserslist-config-acme/index.js':
          "module.exports = ['chrome 159', 'ie 11']"
      },
      ', Internet Explorer'
    ],
    [
      'every section when none is for production',
      {
        'package.json':
          '{"browserslist":{"modern":["chrome 80"],"legacy":["safari 11"]}}'
      },
      ', Chrome 80, Safari 11'
    ],
    [
      'broken usage statistics as unknown browsers',
      { 'browserslist-stats.json': '{ broken' },
      ', unknown browsers'
    ],
    [
      'a broken browserslist as unknown browsers',
      { 'package.json': '{"browserslist":["the good ones"]}' },
      ', unknown browsers'
    ],
    [
      'no browser in React Native, whatever its browserslist says',
      {
        'package.json': '{"browserslist":"baseline 2024"}',
        'apps/web/package.json': '{"dependencies":{"react-native":"0.86.0"}}'
      },
      ', React Native'
    ],
    [
      'no browser in a fork of React Native',
      {
        'apps/web/package.json':
          '{"dependencies":{"react-native":"npm:react-native-tvos@latest"}}'
      },
      ', React Native'
    ],
    [
      'the browsers of a website beside a React Native app',
      {
        'package.json': '{"browserslist":"baseline 2024"}',
        'apps/web/package.json': '{"dependencies":{"react":"19.2.0"}}',
        'apps/mobile/package.json': '{"dependencies":{"react-native":"0.86.0"}}'
      },
      ', Chrome 130, Firefox 132, Safari 18.2'
    ],
    [
      'the widely available browsers, when nothing names one',
      {},
      '(baseline widely available, since there is no browserslist)'
    ]
  ])('reads %s', (_title, files, label) => {
    expect(readTarget(files)).toContain(label)
  })

  it('puts what is asked before what the project says', () => {
    const label = readTarget(
      { '.nvmrc': '22', '.browserslistrc': 'chrome 100' },
      { node: '26', browsers: 'chrome 120' }
    )

    expect(label).toBe('Node.js 26, Chrome 120')
  })

  it.each([
    [{ node: 'latest' }, 'cannot read the Node.js "latest"'],
    [{ browsers: 'the good ones' }, 'cannot read the browsers "the good ones"'],
    [{ browsers: 'op_mini all' }, 'cannot read the browsers "op_mini all"']
  ])('says what is wrong in %j', (asked, message) => {
    expect(() => {
      return readTarget({}, asked)
    }).toThrow(message)
  })
})

describe('the versions of the package', () => {
  const rules: readonly (readonly [string, Rule])[] = [
    recommended,
    opinionated
  ].flatMap((list) => {
    return Object.entries<Rule>(list.rules)
  })
  const rulesWithBrowsers = rules.filter(([, rule]) => {
    return rule.needs?.browsers !== undefined
  })

  it.each(rulesWithBrowsers)(
    'are those of the web platform data for %s',
    (_name, { use = '', needs }) => {
      expect(needs?.browsers).toStrictEqual(OFFICIAL_BROWSERS.get(use))
    }
  )
})
