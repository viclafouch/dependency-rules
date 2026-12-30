import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { onTestFinished } from 'vitest'

export const createTemporaryFolder = () => {
  return mkdtempSync(join(tmpdir(), 'plutot-'))
}

type Files = Readonly<Record<string, string>>

export const writeFiles = (folder: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true })
    writeFileSync(join(folder, path), content)
  }
}

export const createTestFolder = (files: Files = {}) => {
  const folder = createTemporaryFolder()
  writeFiles(folder, files)
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  return folder
}
