import { globSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const DOCKERFILES = '**/{Dockerfile,Dockerfile.*,*.Dockerfile,Containerfile}'
const COPIES_A_MANIFEST =
  /^\s*COPY\b.*(?:package\S*\.json|pnpm-lock\S*\.yaml)/imu

export const listDockerfilesWithout = (projectDir: string, file: string) => {
  return globSync(DOCKERFILES, {
    withFileTypes: true,
    cwd: projectDir,
    exclude: ['**/node_modules/**', '**/.git/**']
  })
    .filter((entry) => {
      return entry.isFile()
    })
    .map(({ parentPath, name }) => {
      return join(parentPath, name)
    })
    .filter((path) => {
      const text = readFileSync(path, 'utf8')

      return COPIES_A_MANIFEST.test(text) && !text.includes(file)
    })
    .map((path) => {
      return relative(projectDir, path)
    })
}
