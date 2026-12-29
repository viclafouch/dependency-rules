import { existsSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import type { Refusal } from './find-refusals.ts'
import { findRepositoryDir } from './load-rules.ts'

const escapeData = (text: string) => {
  return text
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
}

const escapeProperty = (text: string) => {
  return escapeData(text).replaceAll(':', '%3A').replaceAll(',', '%2C')
}

const findLine = (path: string, alias: string) => {
  const lines = existsSync(path) ? readFileSync(path, 'utf8').split('\n') : []
  const index = lines.findIndex((line) => {
    return line.trimStart().startsWith(`${JSON.stringify(alias)}:`)
  })

  return Math.max(index, 0) + 1
}

export const describeAnnotations = (
  refusals: readonly Refusal[],
  projectDir: string
) => {
  const repositoryDir = findRepositoryDir(projectDir)

  return refusals
    .map(({ alias, name, workspace, rule: { use, why } }) => {
      const path = join(projectDir, workspace, 'package.json')
      const file = posix.relative(repositoryDir, path)
      const title = `${name} is not used in this project`
      const text = [use && `Use instead: ${use}`, why].filter(Boolean)

      return `::error file=${escapeProperty(file)},line=${findLine(path, alias)},title=${escapeProperty(title)}::${escapeData(text.join('\n') || title)}`
    })
    .join('\n')
}
