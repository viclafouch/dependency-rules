import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { buffer } from 'node:stream/consumers'
import { pipeline } from 'node:stream/promises'

const GIT_ENVIRONMENT = {
  GIT_COMMON_DIR: undefined,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_NO_LAZY_FETCH: '1',
  GIT_PREFIX: undefined,
  GIT_WORK_TREE: undefined
}

export const git = async (
  projectDir: string,
  args: readonly string[],
  input = ''
): Promise<Buffer> => {
  const child = spawn('git', args, {
    cwd: projectDir,
    stdio: ['pipe', 'pipe', 'ignore'],
    env: { ...process.env, ...GIT_ENVIRONMENT }
  })

  const [answer] = await Promise.allSettled([
    buffer(child.stdout),
    once(child, 'close'),
    pipeline([input], child.stdin)
  ])

  return answer.status === 'fulfilled' && child.exitCode === 0
    ? answer.value
    : Buffer.alloc(0)
}

export const readRevisions = async (
  projectDir: string,
  revisions: readonly string[]
) => {
  const answer = await git(
    projectDir,
    ['cat-file', '--batch'],
    revisions
      .map((revision) => {
        return `${revision}\n`
      })
      .join('')
  )
  let offset = 0

  return revisions.map((revision) => {
    const lineEnd = answer.indexOf('\n', offset)

    const { type, size } =
      / (?<type>\w+) (?<size>\d+)$/u.exec(
        answer.toString('utf8', offset, Math.max(lineEnd, offset))
      )?.groups ?? {}
    const start = lineEnd === -1 ? answer.length : lineEnd + 1
    const end = start + Number(size ?? 0)
    offset = size === undefined ? start : end + 1

    return {
      revision,
      isFound: size !== undefined,
      text: type === 'blob' ? answer.toString('utf8', start, end) : null
    }
  })
}
