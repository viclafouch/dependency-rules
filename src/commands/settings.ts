import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { matchIsRecord, readManifest } from '#src/project/manifest.ts'
import { readYaml, setYamlField } from './yaml-setting.ts'

export type ReadOutput = (args: readonly string[]) => string

export type Settings = {
  findFile: (projectDir: string) => string
  findConflict: (projectDir: string) => string | null
  write: (projectDir: string, readOutput: ReadOutput) => void
}

export const AUBE_SCANNER_FILE = 'plutot.scanner.mjs'
const PNPM_ENTRY = 'node_modules/.pnpm-config/plutot/dist/pnpm.cjs'
const PNPM_FILE = 'pnpm-workspace.yaml'
const BUN_FILE = 'bunfig.toml'
const BUN_LINES = '[install.security]\nscanner = "plutot"\n'
const SCANNER_OF_BUN =
  /^\[install\.security\][^[]*?^\s*scanner\s*=\s*["']plutot["']/mu
const SECURITY_OF_BUN = /^[^#\n]*\bsecurity\b/mu

const PNPMFILE_OF_NPMRC = /^\s*pnpmfile\s*=\s*([^;#\r\n]+)/mu

export const readText = (path: string) => {
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

const describeOtherScanner = (file: string) => {
  return `${file} already has a security setting, and there is room for one scanner alone.`
}

const findAubeFile = (projectDir: string) => {
  return !existsSync(join(projectDir, 'aube-workspace.yaml')) &&
    existsSync(join(projectDir, PNPM_FILE))
    ? PNPM_FILE
    : 'aube-workspace.yaml'
}

const listTexts = (value: unknown) => {
  return [value].flat().filter((item) => {
    return typeof item === 'string'
  })
}

const keepWorkspaces = (text: string, projectDir: string) => {
  const path = join(projectDir, 'package.json')
  const { workspaces } = existsSync(path) ? readManifest(path) : {}
  const packages = matchIsRecord(workspaces) ? workspaces.packages : workspaces
  const patterns = listTexts(packages)

  return text === '' && patterns.length > 0
    ? setYamlField(text, 'packages', patterns)
    : text
}

export const aubeSettings: Settings = {
  findFile: findAubeFile,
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
        setYamlField(
          keepWorkspaces(text, projectDir),
          'securityScanner',
          `./${AUBE_SCANNER_FILE}`
        )
      )
    }
  }
}

export const bunSettings: Settings = {
  findFile: () => {
    return BUN_FILE
  },
  findConflict: (projectDir) => {
    const text = readText(join(projectDir, BUN_FILE))

    return SCANNER_OF_BUN.test(text) || !SECURITY_OF_BUN.test(text)
      ? null
      : describeOtherScanner(BUN_FILE)
  },
  write: (projectDir) => {
    const path = join(projectDir, BUN_FILE)
    const text = readText(path)
    const gap = text === '' || text.endsWith('\n') ? '' : '\n'

    if (!SCANNER_OF_BUN.test(text)) {
      writeFileSync(path, `${text}${gap}\n${BUN_LINES}`)
    }
  }
}

const listPnpmfilesInUse = (projectDir: string, readOutput: ReadOutput) => {
  const isPnpm10 = readOutput(['--version']).startsWith('10.')
  const [, fromNpmrc] = isPnpm10
    ? (PNPMFILE_OF_NPMRC.exec(readText(join(projectDir, '.npmrc'))) ?? [])
    : []

  if (fromNpmrc !== undefined) {
    return [fromNpmrc.trim().replaceAll(/^["']|["']$/gu, '')]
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
  findFile: () => {
    return PNPM_FILE
  },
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
      pnpmfile === undefined || pnpmfile === null
        ? listPnpmfilesInUse(projectDir, readOutput)
        : known
    writeFileSync(path, setYamlField(text, 'pnpmfile', [PNPM_ENTRY, ...files]))
  }
}
