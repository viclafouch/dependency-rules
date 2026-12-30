import { existsSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { findRepositoryDir } from '#src/project/find-folders.ts'
import type { Refusal } from '#src/rules/find-refusals.ts'

const escapeData = (text: string) => {
  return text
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
}

const escapeProperty = (text: string) => {
  return escapeData(text).replaceAll(':', '%3A').replaceAll(',', '%2C')
}

const SECTION = /^\s*"(?:d|devD|optionalD|peerD)ependencies"\s*:/u

const findLine = (path: string, alias: string) => {
  const lines = existsSync(path) ? readFileSync(path, 'utf8').split('\n') : []
  const starts = lines.flatMap((line, index) => {
    return SECTION.test(line) ? [index] : []
  })
  const found = starts
    .map((start) => {
      const end = lines.findIndex((line, index) => {
        return index >= start && line.includes('}')
      })

      return lines.findIndex((line, index) => {
        return (
          index >= start &&
          index <= end &&
          line.includes(`${JSON.stringify(alias)}:`)
        )
      })
    })
    .find((index) => {
      return index !== -1
    })

  return (found ?? 0) + 1
}

export const describeAnnotations = (
  refusals: readonly Refusal[],
  projectDir: string
) => {
  const repositoryDir = findRepositoryDir(projectDir)
  const annotations = refusals.map(
    ({ alias, name, workspace, rule: { use, why } }) => {
      const path = join(projectDir, workspace, 'package.json')
      const file = posix.relative(repositoryDir, path)
      const title = `${name} is not used in this project`
      const text = [use && `Use instead: ${use}`, why].filter(Boolean)

      return `::error file=${escapeProperty(file)},line=${findLine(path, alias)},title=${escapeProperty(title)}::${escapeData(text.join('\n') || title)}`
    }
  )

  return [...new Set(annotations)].join('\n')
}
