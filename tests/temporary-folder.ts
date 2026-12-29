import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { onTestFinished } from 'vitest'

export const createTemporaryFolder = () => {
  return mkdtempSync(join(tmpdir(), 'plutot-'))
}

export const createTestFolder = () => {
  const folder = createTemporaryFolder()
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  return folder
}
