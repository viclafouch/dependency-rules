import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { describeOldNode } from '#src/managers/oldest-node.ts'
import { PROOF_VARIABLE } from '#src/managers/proof.ts'
import { findConfigFile } from '#src/project/find-folders.ts'
import { matchIsRecord, readManifest } from '#src/project/manifest.ts'
import { printList } from '#src/text/print-list.ts'
import { listDockerfilesWithout } from './dockerfiles.ts'
import { warnAboutIgnoredFiles } from './ignored.ts'
import {
  AUBE_SCANNER_FILE,
  aubeSettings,
  bunSettings,
  pnpmSettings,
  type ReadOutput,
  readText,
  type Settings
} from './settings.ts'

type Command = readonly [string, ...string[]]

type ExtraFile = { name: string; content: string; mark: string }

type Manager = {
  lockfile: string
  runner: string
  commands: readonly [Command, ...Command[]]
  extraFile?: ExtraFile
  settings?: Settings
  lastCommand: Command
  fileForFrozenInstalls?: string
}

const CONFIG = `import { defineConfig } from 'plutot'

export default defineConfig({
  replace: {},
  allow: []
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
    runner: 'aubx',
    commands: [
      ['aube', 'add', '-D', '--ignore-workspace-root-check', 'plutot']
    ],
    extraFile: {
      name: AUBE_SCANNER_FILE,
      content: AUBE_SCANNER,
      mark: "import('plutot')"
    },
    settings: aubeSettings,
    lastCommand: ['aube', 'install', '--no-frozen-lockfile']
  },
  {
    lockfile: 'bun.lock',
    runner: 'bunx',
    commands: [['bun', 'add', '-d', 'plutot']],
    settings: bunSettings,
    lastCommand: ['bun', 'install']
  },
  {
    lockfile: 'pnpm-lock.yaml',
    runner: 'pnpm dlx',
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
    settings: pnpmSettings,
    lastCommand: [
      'pnpm',
      'install',
      '--no-frozen-lockfile',
      '--config.optimistic-repeat-install=false'
    ],
    fileForFrozenInstalls: 'pnpm-workspace.yaml'
  },
  {
    lockfile: 'package-lock.json',
    runner: 'npx',
    commands: [['npm', 'install', '-D', 'plutot']],
    extraFile: {
      name: '.npm-extension.mjs',
      content: NPM_EXTENSION,
      mark: "import('plutot/npm')"
    },
    lastCommand: ['npm', 'install'],
    fileForFrozenInstalls: '.npm-extension.mjs'
  }
]

const PRINT_USER_AGENT = [
  'exec',
  'node',
  '-p',
  'process.env.npm_config_user_agent'
]

const ONLY_CHECK_WORKS =
  '`plutot check` still works: run it in a commit hook and in the CI.'

const checkNpm = (readOutput: ReadOutput) => {
  const version = readOutput(['--version'])

  if (Number.parseInt(version, 10) < OLDEST_NPM) {
    throw new Error(
      `npm ${version} cannot refuse a package at install time: npm ${OLDEST_NPM} and later can. ${ONLY_CHECK_WORKS}`
    )
  }

  if (readOutput(['config', 'get', 'ignore-scripts']) === 'true') {
    throw new Error(
      `The npm config here sets ignore-scripts, so npm would skip the rules, and write a lockfile that \`npm ci\` refuses. ${ONLY_CHECK_WORKS}`
    )
  }
}

const matchHasManyLockfiles = (readOutput: ReadOutput) => {
  try {
    return (
      readOutput(['config', 'get', 'shared-workspace-lockfile']) === 'false'
    )
  } catch {
    return false
  }
}

const checkPnpm = (readOutput: ReadOutput) => {
  const version = readOutput(['--version'])
  const [major = 0, minor = 0] = version.split('.').map(Number)
  const oldest = major < OLDEST_PNPM_12.major ? OLDEST_PNPM_10 : OLDEST_PNPM_12

  if (
    major < oldest.major ||
    (major === oldest.major && minor < oldest.minor)
  ) {
    throw new Error(
      `pnpm ${version} cannot refuse a package at install time: pnpm ${oldest.major}.${oldest.minor} and later can. ${ONLY_CHECK_WORKS}`
    )
  }

  if (major >= OLDEST_PNPM_12.major) {
    return
  }

  if (matchHasManyLockfiles(readOutput)) {
    throw new Error(
      `One lockfile per workspace needs pnpm 12.16. ${ONLY_CHECK_WORKS}`
    )
  }

  const [, ownNode = ''] =
    /node\/v(\S+)/u.exec(readOutput(PRINT_USER_AGENT)) ?? []
  const oldNode = ownNode === '' ? null : describeOldNode(ownNode)

  if (oldNode !== null) {
    throw new Error(
      `This pnpm ${version} is the standalone program, which brings its own Node.js, so plutot cannot run in it: ${oldNode}. Move the project to pnpm 11 or later, or install pnpm 10 with npm. ${ONLY_CHECK_WORKS}`
    )
  }
}

const toProgram = ([program, ...args]: Command) => {
  return process.platform === 'win32'
    ? (['cmd.exe', ['/d', '/c', program, ...args]] as const)
    : ([program, args] as const)
}

const runAll = (
  commands: readonly Command[],
  projectDir: string,
  proof: Readonly<Record<string, string>> = {}
) => {
  for (const command of commands) {
    const [program, args] = toProgram(command)
    execFileSync(program, args, {
      cwd: projectDir,
      stdio: 'inherit',
      env: { ...process.env, ...proof }
    })
  }
}

const matchCallsPlutot = (command: Command, projectDir: string) => {
  const folder = mkdtempSync(join(tmpdir(), 'plutot-'))
  const file = join(folder, 'proof')

  try {
    runAll([command], projectDir, { [PROOF_VARIABLE]: file })

    return existsSync(file)
  } finally {
    rmSync(folder, { recursive: true })
  }
}

const checkExtraFile = (
  { name, content, mark }: ExtraFile,
  projectDir: string
) => {
  const commonJsName = name.replace(/\.mjs$/u, '.cjs')

  if (existsSync(join(projectDir, commonJsName))) {
    throw new Error(
      `${commonJsName} already exists, and npm takes one extension alone. Turn it into ${name}, add this to it, then run \`init\` again:\n\n${content}`
    )
  }

  const text = readText(join(projectDir, name))

  if (text !== '' && !text.includes(mark)) {
    throw new Error(
      `${name} already exists. Add this to it, then run \`init\` again:\n\n${content}`
    )
  }
}

const listLockfiles = (folder: string) => {
  return MANAGERS.filter(({ lockfile }) => {
    return existsSync(join(folder, lockfile))
  })
}

export const readInitCommand = (projectDir: string) => {
  const [manager] = listLockfiles(projectDir)

  return manager === undefined ? null : `${manager.runner} plutot init`
}

const findRootAbove = (folder: string): string | null => {
  const parent = dirname(folder)

  if (parent === folder) {
    return null
  }

  return listLockfiles(parent).length > 0 ? parent : findRootAbove(parent)
}

const describeMissingLockfile = (projectDir: string) => {
  if (existsSync(join(projectDir, 'yarn.lock'))) {
    return `Yarn cannot refuse a package at install time. ${ONLY_CHECK_WORKS}`
  }

  if (existsSync(join(projectDir, 'bun.lockb'))) {
    return 'plutot reads the text lockfile of Bun: run `bun install --save-text-lockfile`, then `init` again.'
  }

  const root = findRootAbove(projectDir)

  return root === null
    ? 'plutot needs the lockfile of npm, pnpm, Bun or aube: run an install first, then `init` again.'
    : `Run \`init\` at the root of the project, where its lockfile is: ${relative(projectDir, root)}`
}

const warnAboutDockerfiles = (projectDir: string, file: string) => {
  const dockerfiles = listDockerfilesWithout(projectDir, file)

  if (dockerfiles.length > 0) {
    console.warn(
      `\n! The lockfile now needs ${file} beside it. Add it to the COPY of package.json in ${printList(dockerfiles)}, or the image stops building.`
    )
  }
}

const warnAboutOldNpm = (projectDir: string) => {
  const { devEngines } = readManifest(join(projectDir, 'package.json'))

  if (!matchIsRecord(devEngines) || devEngines.packageManager === undefined) {
    console.warn(
      `\n! npm ${OLDEST_NPM - 1} skips the rules, and writes a lockfile that \`npm ci\` refuses. To keep it out, add this to package.json:\n  "devEngines": { "packageManager": { "name": "npm", "version": ">=${OLDEST_NPM}" } }\n`
    )
  }
}

const createConfig = (projectDir: string) => {
  const isModule =
    readManifest(join(projectDir, 'package.json')).type === 'module'
  const path = join(projectDir, `plutot.config.${isModule ? 'ts' : 'mts'}`)
  writeFileSync(path, CONFIG)

  return path
}

export const init = (projectDir: string) => {
  const [manager] = listLockfiles(projectDir)

  if (manager === undefined) {
    throw new Error(describeMissingLockfile(projectDir))
  }

  const { commands, extraFile, settings, lastCommand, fileForFrozenInstalls } =
    manager
  const [[command]] = commands

  const readOutput: ReadOutput = (args) => {
    const [program, programArgs] = toProgram([command, ...args])

    return execFileSync(program, programArgs, {
      cwd: projectDir,
      encoding: 'utf8'
    }).trim()
  }

  if (extraFile !== undefined) {
    checkExtraFile(extraFile, projectDir)
  }

  const conflict = settings?.findConflict(projectDir) ?? null

  if (conflict !== null) {
    throw new Error(`${conflict} ${ONLY_CHECK_WORKS}`)
  }

  if (command === 'npm') {
    checkNpm(readOutput)
  }

  if (command === 'pnpm') {
    checkPnpm(readOutput)
  }

  runAll(commands, projectDir)

  const configFile = findConfigFile(projectDir) ?? createConfig(projectDir)

  if (
    extraFile !== undefined &&
    !existsSync(join(projectDir, extraFile.name))
  ) {
    writeFileSync(join(projectDir, extraFile.name), extraFile.content)
  }

  settings?.write(projectDir, readOutput)

  if (!matchCallsPlutot(lastCommand, projectDir)) {
    throw new Error(
      `${command} installed the project and never called plutot, so nothing is refused yet. A setting of the project turns it off, such as another scanner, another pnpmfile or an ignored extension. ${ONLY_CHECK_WORKS}`
    )
  }

  if (command === 'npm') {
    warnAboutOldNpm(projectDir)
  }

  warnAboutIgnoredFiles(projectDir, [
    basename(configFile),
    ...(extraFile === undefined ? [] : [extraFile.name]),
    ...(settings === undefined ? [] : [settings.findFile(projectDir)])
  ])
  console.info(
    `✓ Each install now follows ${basename(configFile)}. Commit the changes to share it.`
  )

  if (fileForFrozenInstalls !== undefined) {
    warnAboutDockerfiles(projectDir, fileForFrozenInstalls)
  }
}
