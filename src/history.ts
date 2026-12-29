import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { buffer } from 'node:stream/consumers'
import { pipeline } from 'node:stream/promises'
import {
  type Dependency,
  readDependencies,
  type ReadCatalogVersion
} from './dependencies.ts'
import { parseManifest } from './manifest.ts'
import {
  createCatalogReader,
  createSettings,
  YAML_FILES
} from './workspaces.ts'

const OTHER_COMMITS = [
  'MERGE_HEAD',
  'CHERRY_PICK_HEAD',
  'REBASE_HEAD'
] as const satisfies readonly string[]
const CATALOG_PREFIX = 'catalog:'

const GIT_ENVIRONMENT = {
  GIT_COMMON_DIR: undefined,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_NO_LAZY_FETCH: '1',
  GIT_PREFIX: undefined,
  GIT_WORK_TREE: undefined
}

const git = async (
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

const readRevisions = async (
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

const parseCommitted = (text: string | null | undefined) => {
  try {
    return parseManifest(text ?? '{}', 'a committed package.json')
  } catch {
    return {}
  }
}

const toManifestPath = (workspace: string) => {
  return `./${workspace}/package.json`
}

type CommittedTexts = {
  root: string | null
  yamlTexts: readonly string[]
  manifests: readonly { workspace: string; text: string | null }[]
}

const readCommittedTexts = async (
  projectDir: string,
  commit: string,
  workspaces: readonly string[]
) => {
  const answers = await readRevisions(projectDir, [
    ...OTHER_COMMITS,
    commit,
    ...[
      toManifestPath('.'),
      ...YAML_FILES.map((file) => {
        return `./${file}`
      }),
      ...workspaces.map(toManifestPath)
    ].map((path) => {
      return `${commit}:${path}`
    })
  ])
  const found = new Map(
    answers.map((answer) => {
      return [answer.revision, answer]
    })
  )
  const readText = (path: string) => {
    return found.get(`${commit}:${path}`)?.text ?? null
  }
  const matchIsFound = (revision: string) => {
    return found.get(revision)?.isFound === true
  }

  return {
    hasCommit: matchIsFound(commit),
    otherCommits: OTHER_COMMITS.filter(matchIsFound),
    texts: {
      root: readText(toManifestPath('.')),
      yamlTexts: YAML_FILES.flatMap((file) => {
        return readText(`./${file}`) ?? []
      }),
      manifests: workspaces.map((workspace) => {
        return { workspace, text: readText(toManifestPath(workspace)) }
      })
    }
  }
}

const readCommittedCatalogs = async ({ root, yamlTexts }: CommittedTexts) => {
  try {
    return createCatalogReader(
      await createSettings(parseCommitted(root), yamlTexts)
    )
  } catch {
    return null
  }
}

const matchIsFromCatalog = ({ specifier }: Dependency) => {
  return specifier.startsWith(CATALOG_PREFIX)
}

const parseDependencies = async (commit: CommittedTexts) => {
  const parse = (readCatalogVersion?: ReadCatalogVersion) => {
    return commit.manifests.flatMap(({ workspace, text }) => {
      return readDependencies(
        parseCommitted(text),
        workspace,
        readCatalogVersion
      )
    })
  }
  const dependencies = parse()

  if (!dependencies.some(matchIsFromCatalog)) {
    return dependencies
  }

  const readCatalogVersion = await readCommittedCatalogs(commit)

  return readCatalogVersion === null
    ? dependencies.filter((dependency) => {
        return !matchIsFromCatalog(dependency)
      })
    : parse(readCatalogVersion)
}

export const readCommitted = async (
  projectDir: string,
  workspaces: readonly string[],
  commit = 'HEAD'
) => {
  const { hasCommit, otherCommits, texts } = await readCommittedTexts(
    projectDir,
    commit,
    workspaces
  )
  const known = texts.manifests.flatMap(({ workspace, text }) => {
    return text ? [workspace] : []
  })

  return {
    commit,
    asked: new Set(workspaces),
    dependencies: await parseDependencies(texts),
    workspaces: new Set(known),
    hasCommit,
    otherCommits
  }
}

export const findBase = async (projectDir: string, asked: string) => {
  const answer = await git(projectDir, [
    'merge-base',
    '--end-of-options',
    asked,
    'HEAD'
  ])

  return answer.toString().trim() || `${asked}^{commit}`
}

export type Committed = Awaited<ReturnType<typeof readCommitted>>

const toKey = ({ workspace, name }: Dependency) => {
  return `${workspace}>${name}`
}

const toLineKey = ({ workspace, alias, specifier }: Dependency) => {
  return `${workspace}>${alias}@${specifier}`
}

const dropKnown = (
  dependencies: readonly Dependency[],
  known: readonly Dependency[]
) => {
  const names = new Set(known.map(toKey))
  const lines = new Set(
    known
      .filter((dependency) => {
        return !matchIsFromCatalog(dependency)
      })
      .map(toLineKey)
  )

  return dependencies.filter((dependency) => {
    return !names.has(toKey(dependency)) && !lines.has(toLineKey(dependency))
  })
}

const listMovedWorkspaces = async (projectDir: string, commit: string) => {
  const files = await git(projectDir, ['ls-tree', '-rz', '--name-only', commit])

  return files
    .toString()
    .split('\0')
    .filter((path) => {
      return (
        path.endsWith('/package.json') && !existsSync(join(projectDir, path))
      )
    })
    .map((path) => {
      return dirname(path)
    })
}

type KeepNewParams = {
  dependencies: readonly Dependency[]
  projectDir: string
  readLocked: () => Promise<readonly Dependency[]>
  committed: Promise<Committed>
}

const readCommittedOf = async (
  { projectDir, committed }: KeepNewParams,
  workspaces: ReadonlySet<string>
) => {
  const early = await committed

  return workspaces.isSubsetOf(early.asked)
    ? early
    : readCommitted(projectDir, [...workspaces], early.commit)
}

export const keepNew = async (params: KeepNewParams) => {
  const { dependencies, projectDir, readLocked } = params
  const workspaces = new Set(
    dependencies.map(({ workspace }) => {
      return workspace
    })
  )
  const head = await readCommittedOf(params, workspaces)
  const newSinceHead = dropKnown(dependencies, head.dependencies)

  if (newSinceHead.length === 0) {
    return []
  }

  if (!head.hasCommit) {
    return dropKnown(newSinceHead, await readLocked())
  }

  const others = await Promise.all(
    head.otherCommits.map(async (commit) => {
      return readCommitted(projectDir, [...workspaces], commit)
    })
  )
  const uncommitted = dropKnown(
    newSinceHead,
    others.flatMap((other) => {
      return other.dependencies
    })
  )
  const committedWorkspaces = new Set(
    [head, ...others].flatMap((commit) => {
      return [...commit.workspaces]
    })
  )
  const isInCommittedWorkspace = ({ workspace }: Dependency) => {
    return committedWorkspaces.has(workspace)
  }

  if (uncommitted.every(isInCommittedWorkspace)) {
    return uncommitted
  }

  const moved = await readCommitted(
    projectDir,
    await listMovedWorkspaces(projectDir, head.commit),
    head.commit
  )
  const movedNames = new Set(
    moved.dependencies.map(({ name }) => {
      return name
    })
  )

  return uncommitted.filter((dependency) => {
    return (
      isInCommittedWorkspace(dependency) || !movedNames.has(dependency.name)
    )
  })
}
