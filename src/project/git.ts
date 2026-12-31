import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join, relative } from 'node:path'
import { buffer } from 'node:stream/consumers'
import { pipeline } from 'node:stream/promises'
import { findRepositoryDir } from './find-folders.ts'

const GIT_ENVIRONMENT = {
  GIT_COMMON_DIR: undefined,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_PREFIX: undefined,
  GIT_WORK_TREE: undefined
}

type GitOptions = { input?: string; canFetch?: boolean }

export const git = async (
  projectDir: string,
  args: readonly string[],
  { input = '', canFetch = false }: GitOptions = {}
): Promise<Buffer> => {
  const child = spawn('git', args, {
    cwd: projectDir,
    stdio: ['pipe', 'pipe', 'ignore'],
    env: {
      ...process.env,
      ...GIT_ENVIRONMENT,
      GIT_NO_LAZY_FETCH: canFetch ? '0' : '1'
    }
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

const matchFitsOnALine = (revision: string) => {
  return !revision.includes('\n')
}

export const readRevisions = async (
  projectDir: string,
  revisions: readonly string[]
) => {
  const answer = await git(projectDir, ['cat-file', '--batch'], {
    input: revisions
      .filter(matchFitsOnALine)
      .map((revision) => {
        return `${revision}\n`
      })
      .join('')
  })
  let offset = 0

  return revisions.map((revision) => {
    if (!matchFitsOnALine(revision)) {
      return { revision, isFound: false, text: null }
    }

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

export const readFilesAt = async (
  projectDir: string,
  commit: string,
  paths: readonly string[]
) => {
  const repositoryDir = findRepositoryDir(projectDir)
  const tracked = paths.filter((path) => {
    return !relative(repositoryDir, join(projectDir, path)).startsWith('..')
  })

  if (tracked.length === 0) {
    return []
  }

  const answers = await readRevisions(
    projectDir,
    tracked.map((path) => {
      return `${commit}:./${path}`
    })
  )

  return tracked.flatMap((path, index) => {
    const text = answers[index]?.text ?? null

    return text === null ? [] : [{ path, text }]
  })
}
