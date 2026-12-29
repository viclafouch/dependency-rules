import { existsSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import {
  type Dependency,
  readDependencies,
  type ReadCatalogVersion
} from './dependencies.ts'
import { git, readRevisions } from './git.ts'
import { findRepositoryDir } from './load-rules.ts'
import { parseManifest, readManifest } from './manifest.ts'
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

const matchIsShallow = async (projectDir: string) => {
  const answer = await git(projectDir, ['rev-parse', '--is-shallow-repository'])

  return answer.toString().trim() === 'true'
}

export const readBase = async (
  projectDir: string,
  workspaces: readonly string[],
  asked: string
): Promise<Committed | null> => {
  const answer = await git(projectDir, [
    'merge-base',
    '--end-of-options',
    asked,
    'HEAD'
  ])
  const mergeBase = answer.toString().trim()

  if (mergeBase === '' && (await matchIsShallow(projectDir))) {
    return null
  }

  const base = await readCommitted(
    projectDir,
    workspaces,
    mergeBase || `${asked}^{commit}`
  )

  return base.hasCommit ? { ...base, otherCommits: [] } : null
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

const readName = (manifest: Readonly<Record<string, unknown>>) => {
  return typeof manifest.name === 'string' ? manifest.name : null
}

const listGoneManifests = async (projectDir: string, commit: string) => {
  const repositoryDir = findRepositoryDir(projectDir)
  const files = await git(projectDir, [
    'ls-tree',
    '-rz',
    '--full-tree',
    '--name-only',
    commit
  ])
  const gone = files
    .toString()
    .split('\0')
    .filter((path) => {
      return (
        basename(path) === 'package.json' &&
        !existsSync(join(repositoryDir, path))
      )
    })
  const texts = await readRevisions(
    projectDir,
    gone.map((path) => {
      return `${commit}:${path}`
    })
  )

  return texts.map(({ text }) => {
    return parseCommitted(text)
  })
}

const createMovedMatcher = async (projectDir: string, commit: string) => {
  const gone = await listGoneManifests(projectDir, commit)

  return ({ workspace, alias, name }: Dependency) => {
    const path = join(projectDir, workspace, 'package.json')
    const ownName = existsSync(path) ? readName(readManifest(path)) : null

    return (
      ownName !== null &&
      gone.some((manifest) => {
        return (
          readName(manifest) === ownName &&
          readDependencies(manifest, workspace).some((dependency) => {
            return dependency.alias === alias || dependency.name === name
          })
        )
      })
    )
  }
}

const matchIsRebasing = async (projectDir: string) => {
  const paths = await git(projectDir, [
    'rev-parse',
    '--git-path',
    'rebase-merge',
    '--git-path',
    'rebase-apply'
  ])

  return paths
    .toString()
    .trim()
    .split('\n')
    .some((path) => {
      return path !== '' && existsSync(resolve(projectDir, path))
    })
}

const listCommitsInProgress = async (
  projectDir: string,
  { otherCommits }: Committed
) => {
  const isRebasing =
    otherCommits.includes('REBASE_HEAD') && (await matchIsRebasing(projectDir))

  return otherCommits.filter((commit) => {
    return commit !== 'REBASE_HEAD' || isRebasing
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

  const inProgress = await listCommitsInProgress(projectDir, head)
  const others = await Promise.all(
    inProgress.map(async (commit) => {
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

  const matchIsMoved = await createMovedMatcher(projectDir, head.commit)

  return uncommitted.filter((dependency) => {
    return isInCommittedWorkspace(dependency) || !matchIsMoved(dependency)
  })
}
