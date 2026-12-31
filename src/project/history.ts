import { existsSync } from 'node:fs'
import { posix, resolve } from 'node:path'
import {
  type Dependency,
  readDependencies,
  type ReadCatalogVersion
} from './dependencies.ts'
import { git, readFilesAt, readRevisions } from './git.ts'
import { parseTolerantly } from './manifest.ts'
import { dropMoved, EVERY_MANIFEST, listCommittedNames } from './moved.ts'
import { listTrackedPaths, listUntracked } from './untracked.ts'
import {
  createCatalogReader,
  createSettings,
  listIncluded,
  readYamlFiles,
  YAML_FILES,
  type YamlFile
} from './workspaces.ts'

const OTHER_COMMITS = [
  'MERGE_HEAD',
  'CHERRY_PICK_HEAD',
  'REBASE_HEAD'
] as const satisfies readonly string[]
const CATALOG_PREFIX = 'catalog:'

const toManifestPath = (workspace: string) => {
  return `./${workspace}/package.json`
}

type CommittedTexts = {
  root: string | null
  yamlFiles: readonly YamlFile[]
  manifests: readonly { workspace: string; text: string | null }[]
}

const readCommittedTexts = async (
  projectDir: string,
  commit: string,
  workspaces: readonly string[]
) => {
  const manifests = workspaces.map((workspace) => {
    return {
      workspace,
      paths: listTrackedPaths(projectDir, workspace).map(toManifestPath)
    }
  })
  const answers = await readRevisions(projectDir, [
    ...OTHER_COMMITS,
    commit,
    ...[
      toManifestPath('.'),
      ...YAML_FILES.map((file) => {
        return `./${file}`
      }),
      ...manifests.flatMap(({ paths }) => {
        return paths
      })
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

  const yamlFiles = YAML_FILES.flatMap((path): YamlFile[] => {
    const text = readText(`./${path}`)

    return text === null ? [] : [{ path, text }]
  })

  return {
    hasCommit: matchIsFound(commit),
    otherCommits: OTHER_COMMITS.filter(matchIsFound),
    texts: {
      root: readText(toManifestPath('.')),
      yamlFiles: [
        ...yamlFiles,
        ...(await readFilesAt(
          projectDir,
          commit,
          await listIncluded(yamlFiles)
        ))
      ],
      manifests: manifests.map(({ workspace, paths }) => {
        const text = paths.map(readText).find((content) => {
          return content !== null
        })

        return { workspace, text: text ?? null }
      })
    }
  }
}

const readCommittedCatalogs = async ({ root, yamlFiles }: CommittedTexts) => {
  try {
    return createCatalogReader(
      await createSettings(parseTolerantly(root), yamlFiles)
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
        parseTolerantly(text),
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
    texts,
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

const fetchChangedFiles = async (projectDir: string, commit: string) => {
  const yamlFiles = await readYamlFiles(projectDir)
  await git(
    projectDir,
    [
      'diff',
      '--numstat',
      '--no-ext-diff',
      '--no-relative',
      '--end-of-options',
      commit,
      'HEAD',
      '--',
      EVERY_MANIFEST,
      ...[...YAML_FILES, ...(await listIncluded(yamlFiles))].map((file) => {
        return `:(top,glob)**/${posix.basename(file)}`
      })
    ],
    { canFetch: true }
  )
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

  const commit = mergeBase || `${asked}^{commit}`
  await fetchChangedFiles(projectDir, commit)
  const base = await readCommitted(projectDir, workspaces, commit)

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

export const readNamesIn = async (
  dependencies: readonly Dependency[],
  projectDir: string,
  { commit, texts }: Committed
) => {
  return listCommittedNames(dependencies, {
    projectDir,
    commit,
    readCommittedVersion: await readCommittedCatalogs(texts)
  })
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

  const { true: known = [], false: unknown = [] } = Object.groupBy(
    uncommitted,
    (dependency) => {
      return isInCommittedWorkspace(dependency) ? 'true' : 'false'
    }
  )

  if (unknown.length === 0) {
    return known
  }

  const untracked = await listUntracked(projectDir, [
    ...new Set(
      unknown.map(({ workspace }) => {
        return workspace
      })
    )
  ])
  const { true: outside = [], false: inside = [] } = Object.groupBy(
    unknown,
    ({ workspace }) => {
      return untracked.has(workspace) ? 'true' : 'false'
    }
  )

  const arrivals = [
    ...inside,
    ...(outside.length === 0 ? [] : dropKnown(outside, await readLocked()))
  ]

  if (arrivals.length === 0) {
    return known
  }

  const added = await dropMoved(arrivals, {
    projectDir,
    commit: head.commit,
    readCommittedVersion: await readCommittedCatalogs(head.texts)
  })

  return [...known, ...added]
}
