import { execFileSync } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLI } from './project.ts'

const ROOT = join(import.meta.dirname, '..')
const COMMAND = /\bplutot (?:check|init)\b[^`\n]*/gu
const OPTION = /--[a-z]+/gu
const HELP = execFileSync('node', [CLI, '--help'], { encoding: 'utf8' })

const read = (file: string) => {
  return readFileSync(join(ROOT, file), 'utf8')
}

describe('what an agent reads', () => {
  it.each([
    'README.md',
    'skills/plutot/SKILL.md',
    'site/llms.txt',
    ...globSync('site/docs/*.md', { cwd: ROOT })
  ])('names only options that exist, in %s', (file) => {
    const options = [...read(file).matchAll(COMMAND)].flatMap(([command]) => {
      return [...command.matchAll(OPTION)].map(([option]) => {
        return option
      })
    })

    expect(
      options.filter((option) => {
        return !HELP.includes(`${option} `)
      })
    ).toStrictEqual([])
  })

  it('keeps the sections of llms.txt for links, as its format asks', () => {
    const [, ...sections] = read('site/llms.txt').split(/^## .*$/mu)
    const lines = sections.join('\n').split('\n').filter(Boolean)

    expect(sections).not.toHaveLength(0)
    expect(
      lines.filter((line) => {
        return !/^(?:- \[.+\]\(https:.+\)|<!-- pages -->)/u.test(line)
      })
    ).toStrictEqual([])
  })
})
