import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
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

const COMMITS = [
  'HEAD',
  'MERGE_HEAD',
  'CHERRY_PICK_HEAD',
  'REBASE_HEAD'
] as const satisfies readonly string[]
const CATALOG_PREFIX = 'catalog:'

const git = (projectDir: string, args: readonly string[], input = '') => {
  try {
    return execFileSync('git', args, {
      cwd: projectDir,
      input,
      maxBuffer: Infinity,
      stdio: ['pipe', 'pipe', 'ignore']
    })
  } catch {
    return Buffer.alloc(0)
  }
}

const readRevisions = (projectDir: string, revisions: readonly string[]) => {
  const answer = git(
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

    if (lineEnd === -1) {
      return { revision, text: null }
    }

    const size = / blob (?<size>\d+)$/u.exec(
      answer.toString('utf8', offset, lineEnd)
    )?.groups?.size
    const start = lineEnd + 1
    const end = start + Number(size ?? 0)
    offset = size === undefined ? start : end + 1

    return {
      revision,
      text: size === undefined ? null : answer.toString('utf8', start, end)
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

const readCommittedTexts = (
  projectDir: string,
  workspaces: readonly string[]
) => {
  const paths = [
    toManifestPath('.'),
    ...YAML_FILES.map((file) => {
      return `./${file}`
    }),
    ...workspaces.map(toManifestPath)
  ]
  const texts = new Map(
    readRevisions(
      projectDir,
      COMMITS.flatMap((commit) => {
        return paths.map((path) => {
          return `${commit}:${path}`
        })
      })
    ).map(({ revision, text }) => {
      return [revision, text]
    })
  )

  return COMMITS.map((commit) => {
    return {
      root: texts.get(`${commit}:${toManifestPath('.')}`),
      yamlTexts: YAML_FILES.flatMap((file) => {
        return texts.get(`${commit}:./${file}`) ?? []
      }),
      manifests: workspaces.map((workspace) => {
        return {
          workspace,
          text: texts.get(`${commit}:${toManifestPath(workspace)}`)
        }
      })
    }
  })
}

type CommittedTexts = ReturnType<typeof readCommittedTexts>[number]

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

const readCommitted = async (
  projectDir: string,
  workspaces: readonly string[]
) => {
  const commits = readCommittedTexts(projectDir, workspaces)
  const dependencies = await Promise.all(commits.map(parseDependencies))
  const known = commits.flatMap(({ manifests }) => {
    return manifests.flatMap(({ workspace, text }) => {
      return text ? [workspace] : []
    })
  })

  return { dependencies: dependencies.flat(), workspaces: new Set(known) }
}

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

const listMovedWorkspaces = (projectDir: string) => {
  return git(projectDir, ['ls-tree', '-rz', '--name-only', 'HEAD'])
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

const hasCommit = (projectDir: string) => {
  return git(projectDir, ['rev-parse', '--verify', 'HEAD']).length > 0
}

type KeepNewParams = {
  dependencies: readonly Dependency[]
  projectDir: string
  readLocked: () => Promise<readonly Dependency[]>
}

export const keepNew = async ({
  dependencies,
  projectDir,
  readLocked
}: KeepNewParams) => {
  const workspaces = new Set(
    dependencies.map(({ workspace }) => {
      return workspace
    })
  )
  const committed = await readCommitted(projectDir, [...workspaces])
  const uncommitted = dropKnown(dependencies, committed.dependencies)

  if (uncommitted.length === 0) {
    return []
  }

  if (!hasCommit(projectDir)) {
    return dropKnown(uncommitted, await readLocked())
  }

  const moved = await readCommitted(projectDir, listMovedWorkspaces(projectDir))
  const movedNames = new Set(
    moved.dependencies.map(({ name }) => {
      return name
    })
  )

  return uncommitted.filter(({ name, workspace }) => {
    return committed.workspaces.has(workspace) || !movedNames.has(name)
  })
}
