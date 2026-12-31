import { spawnSync } from 'node:child_process'
import { printList } from '#src/text/print-list.ts'

const listIgnored = (projectDir: string, files: readonly string[]) => {
  const { status, stdout } = spawnSync('git', ['check-ignore', ...files], {
    cwd: projectDir,
    encoding: 'utf8'
  })

  return status === 0 ? stdout.trim().split('\n') : []
}

export const warnAboutIgnoredFiles = (
  projectDir: string,
  files: readonly string[]
) => {
  const ignored = listIgnored(projectDir, files)

  if (ignored.length > 0) {
    console.warn(
      `\n! Git ignores ${printList(ignored)}, so your team would not get the rules, and its installs could fail. Commit with \`git add --force ${ignored.join(' ')}\`.\n`
    )
  }
}
