import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DOCKERFILES = '**/{Dockerfile,Dockerfile.*,*.Dockerfile,Containerfile}'
const COPIES_A_LOCKFILE =
  /^\s*COPY\b.*(?:package\S*(?:-lock|\*)\S*\.json|pnpm-lock\S*\.yaml)/imu

const readDockerfile = (path: string) => {
  try {
    return readFileSync(path, 'utf8').replaceAll(/\\\r?\n/gu, ' ')
  } catch {
    return ''
  }
}

export const listDockerfilesWithout = (projectDir: string, file: string) => {
  return globSync(DOCKERFILES, {
    cwd: projectDir,
    exclude: ['**/node_modules/**', '**/.git/**']
  }).filter((path) => {
    const text = readDockerfile(join(projectDir, path))

    return COPIES_A_LOCKFILE.test(text) && !text.includes(file)
  })
}
