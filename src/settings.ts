import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readYaml, setYamlField } from './yaml-setting.ts'

export type ReadOutput = (args: readonly string[]) => string

export type Settings = {
  findConflict: (projectDir: string) => string | null
  write: (projectDir: string, readOutput: ReadOutput) => void
}

export const AUBE_SCANNER_FILE = 'plutot.scanner.mjs'
const PNPM_ENTRY = 'node_modules/.pnpm-config/plutot/dist/pnpm.cjs'
const PNPM_FILE = 'pnpm-workspace.yaml'
const BUN_FILE = 'bunfig.toml'
const BUN_LINES = '[install.security]\nscanner = "plutot"\n'
const SCANNER_OF_BUN =
  /^\[install\.security\][^[]*?^\s*scanner\s*=\s*["'](?<name>[^"']+)["']/mu
const TABLE_OF_BUN = /^\s*\[install\.security\]/mu

export const readText = (path: string) => {
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

const describeOtherScanner = (file: string) => {
  return `${file} already names a security scanner, and there is room for one alone.`
}

const findAubeFile = (projectDir: string) => {
  return !existsSync(join(projectDir, 'aube-workspace.yaml')) &&
    existsSync(join(projectDir, PNPM_FILE))
    ? PNPM_FILE
    : 'aube-workspace.yaml'
}

export const aubeSettings: Settings = {
  findConflict: (projectDir) => {
    const file = findAubeFile(projectDir)
    const { securityScanner } = readYaml(readText(join(projectDir, file)))

    return !securityScanner || securityScanner === `./${AUBE_SCANNER_FILE}`
      ? null
      : describeOtherScanner(file)
  },
  write: (projectDir) => {
    const path = join(projectDir, findAubeFile(projectDir))
    const text = readText(path)

    if (readYaml(text).securityScanner !== `./${AUBE_SCANNER_FILE}`) {
      writeFileSync(
        path,
        setYamlField(text, 'securityScanner', `./${AUBE_SCANNER_FILE}`)
      )
    }
  }
}

export const bunSettings: Settings = {
  findConflict: (projectDir) => {
    const text = readText(join(projectDir, BUN_FILE))
    const name = SCANNER_OF_BUN.exec(text)?.groups?.name

    return name === 'plutot' || !TABLE_OF_BUN.test(text)
      ? null
      : describeOtherScanner(BUN_FILE)
  },
  write: (projectDir) => {
    const path = join(projectDir, BUN_FILE)
    const text = readText(path)
    const gap = text === '' || text.endsWith('\n') ? '' : '\n'

    if (!TABLE_OF_BUN.test(text)) {
      writeFileSync(path, `${text}${gap}\n${BUN_LINES}`)
    }
  }
}

const listTexts = (value: unknown) => {
  return [value].flat().filter((item) => {
    return typeof item === 'string'
  })
}

const listPnpmfilesInUse = (projectDir: string, readOutput: ReadOutput) => {
  const isPnpm10 = readOutput(['--version']).startsWith('10.')
  const [, fromNpmrc] = isPnpm10
    ? (/^pnpmfile\s*=\s*(\S+)\s*$/mu.exec(
        readText(join(projectDir, '.npmrc'))
      ) ?? [])
    : []

  if (fromNpmrc !== undefined) {
    return [fromNpmrc]
  }

  const names = isPnpm10
    ? ['.pnpmfile.cjs']
    : ['.pnpmfile.mjs', '.pnpmfile.cjs']

  return names
    .filter((name) => {
      return existsSync(join(projectDir, name))
    })
    .slice(0, 1)
}

export const pnpmSettings: Settings = {
  findConflict: () => {
    return null
  },
  write: (projectDir, readOutput) => {
    const path = join(projectDir, PNPM_FILE)
    const text = readText(path)
    const { pnpmfile } = readYaml(text)
    const known = listTexts(pnpmfile)

    if (known.includes(PNPM_ENTRY)) {
      return
    }

    const files =
      pnpmfile === undefined
        ? listPnpmfilesInUse(projectDir, readOutput)
        : known
    writeFileSync(path, setYamlField(text, 'pnpmfile', [PNPM_ENTRY, ...files]))
  }
}
