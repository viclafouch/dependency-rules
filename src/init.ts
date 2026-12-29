import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { readManifest } from './manifest.ts'

type Command = readonly [string, ...string[]]

type ReadOutput = (args: readonly string[]) => string

type Settings = {
  files: readonly [string, ...string[]]
  key: RegExp
  lines: string
}

type Manager = {
  lockfile: string
  commands: readonly [Command, ...Command[]]
  extraFile?: { name: string; content: string }
  settings?: Settings
  lastCommand?: Command
}

const CONFIG = `import { defineConfig } from 'plutot'

export default defineConfig({
  extends: ['recommended'],
  rules: {
    // moment: { use: 'Temporal', why: 'The platform ships it.' },
    // zod: 'off',
  }
})
`

const createBootstrap = (path: string, fallback: string) => {
  return `await import('${path}').catch((error) => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') {
    throw error
  }

  // The first install of a fresh clone runs before this package is there.
  return ${fallback}
})`
}

const AUBE_SCANNER_FILE = 'plutot.scanner.mjs'
const AUBE_SCANNER = `export const { scanner } = ${createBootstrap(
  'plutot',
  "{ scanner: { version: '1', scan: async () => [] } }"
)}
`
const NPM_EXTENSION = `const { refuseNewPackages } = ${createBootstrap(
  'plutot/npm',
  '{ refuseNewPackages: () => {} }'
)}

await refuseNewPackages(import.meta.dirname)

export const transformManifest = (manifest) => manifest
`
const OLDEST_NPM = 12
const OLDEST_PNPM_10 = { major: 10, minor: 20 }
const OLDEST_PNPM_12 = { major: 12, minor: 16 }

const MANAGERS: readonly Manager[] = [
  {
    lockfile: 'aube-lock.yaml',
    commands: [
      ['aube', 'add', '-D', '--ignore-workspace-root-check', 'plutot']
    ],
    extraFile: { name: AUBE_SCANNER_FILE, content: AUBE_SCANNER },
    settings: {
      files: ['aube-workspace.yaml', 'pnpm-workspace.yaml'],
      key: /^securityScanner:/mu,
      lines: `securityScanner: ./${AUBE_SCANNER_FILE}\n`
    }
  },
  {
    lockfile: 'bun.lock',
    commands: [['bun', 'add', '-d', 'plutot']],
    settings: {
      files: ['bunfig.toml'],
      key: /^\[install\.security\]/mu,
      lines: '[install.security]\nscanner = "plutot"\n'
    }
  },
  {
    lockfile: 'pnpm-lock.yaml',
    commands: [
      [
        'pnpm',
        'add',
        '-D',
        '--config.ignore-workspace-root-check=true',
        'plutot'
      ],
      ['pnpm', 'add', '--config', 'plutot']
    ],
    settings: {
      files: ['pnpm-workspace.yaml'],
      key: /^pnpmfile:/mu,
      lines: 'pnpmfile:\n  - node_modules/.pnpm-config/plutot/dist/pnpm.mjs\n'
    },
    lastCommand: ['pnpm', 'install', '--no-frozen-lockfile']
  },
  {
    lockfile: 'package-lock.json',
    commands: [['npm', 'install', '-D', 'plutot']],
    extraFile: { name: '.npm-extension.mjs', content: NPM_EXTENSION },
    lastCommand: ['npm', 'install']
  }
]

const ONLY_CHECK_WORKS =
  'Until then, run `plutot check` in a commit hook and in the CI.'

const checkNpm = (readOutput: ReadOutput) => {
  const version = readOutput(['--version'])

  if (Number.parseInt(version, 10) < OLDEST_NPM) {
    throw new Error(
      `npm ${version} cannot refuse a package at install time: npm ${OLDEST_NPM} can. ${ONLY_CHECK_WORKS}`
    )
  }

  if (readOutput(['config', 'get', 'ignore-scripts']) === 'true') {
    throw new Error(
      `Your npm config sets ignore-scripts, so npm skips the rules and writes a lockfile that \`npm ci\` refuses. ${ONLY_CHECK_WORKS}`
    )
  }
}

const checkPnpm = (readOutput: ReadOutput) => {
  const version = readOutput(['--version'])
  const [major = 0, minor = 0] = version.split('.').map(Number)

  const isTooOld =
    major < OLDEST_PNPM_10.major ||
    [OLDEST_PNPM_10, OLDEST_PNPM_12].some((oldest) => {
      return major === oldest.major && minor < oldest.minor
    })

  if (isTooOld) {
    throw new Error(
      `pnpm ${version} cannot refuse a package at install time: pnpm 10.20 and 12.16 can. ${ONLY_CHECK_WORKS}`
    )
  }

  const hasManyLockfiles =
    readOutput(['config', 'get', 'shared-workspace-lockfile']) === 'false'

  if (major < OLDEST_PNPM_12.major && hasManyLockfiles) {
    throw new Error(
      `One lockfile per workspace needs pnpm 12.16. ${ONLY_CHECK_WORKS}`
    )
  }
}

const runAll = (commands: readonly Command[], projectDir: string) => {
  for (const [command, ...args] of commands) {
    execFileSync(command, args, { cwd: projectDir, stdio: 'inherit' })
  }
}

const writeSettings = ({ files, key, lines }: Settings, projectDir: string) => {
  const file =
    files.find((name) => {
      return existsSync(join(projectDir, name))
    }) ?? files[0]
  const path = join(projectDir, file)
  const current = existsSync(path) ? readFileSync(path, 'utf8') : ''

  if (current.includes(lines)) {
    return
  }

  if (key.test(current)) {
    throw new Error(
      `${file} already has this setting. Complete it by hand, then run an install:\n\n${lines}`
    )
  }

  const localPnpmfiles = ['.pnpmfile.mjs', '.pnpmfile.cjs']
    .filter((name) => {
      return lines.startsWith('pnpmfile:') && existsSync(join(projectDir, name))
    })
    .map((name) => {
      return `  - ${name}\n`
    })
  const gap = current === '' || current.endsWith('\n') ? '' : '\n'
  appendFileSync(path, `${gap}\n${lines}${localPnpmfiles.join('')}`)
}

const writeNewFile = (path: string, content: string) => {
  if (!existsSync(path)) {
    writeFileSync(path, content)
  } else if (readFileSync(path, 'utf8') !== content) {
    throw new Error(`${path} already exists. Add this to it:\n\n${content}`)
  }
}

export const init = (projectDir: string) => {
  const manager = MANAGERS.find(({ lockfile }) => {
    return existsSync(join(projectDir, lockfile))
  })

  if (manager === undefined) {
    throw new Error(
      'plutot needs the lockfile of npm, pnpm, Bun or aube: run an install first, then `init` at the root of the project.'
    )
  }

  const [[command]] = manager.commands

  const readOutput: ReadOutput = (args) => {
    return execFileSync(command, args, {
      cwd: projectDir,
      encoding: 'utf8'
    }).trim()
  }

  if (command === 'npm') {
    checkNpm(readOutput)
  }

  if (command === 'pnpm') {
    checkPnpm(readOutput)
  }

  const isModule =
    readManifest(join(projectDir, 'package.json')).type === 'module'
  const configFile = `plutot.config.${isModule ? 'ts' : 'mts'}`

  if (!existsSync(join(projectDir, configFile))) {
    writeFileSync(join(projectDir, configFile), CONFIG)
  }

  runAll(manager.commands, projectDir)

  if (manager.extraFile !== undefined) {
    const { name, content } = manager.extraFile
    writeNewFile(join(projectDir, name), content)
  }

  if (manager.settings !== undefined) {
    writeSettings(manager.settings, projectDir)
  }

  if (manager.lastCommand !== undefined) {
    runAll([manager.lastCommand], projectDir)
  }

  console.info(`✓ Each install now follows ${configFile}.`)
}
