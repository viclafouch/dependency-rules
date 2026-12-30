import { existsSync, realpathSync } from 'node:fs'
import { join, relative } from 'node:path'
import { findRepositoryDir } from './find-folders.ts'
import { git } from './git.ts'

const LINK = /^160000 commit \S+\t(?<path>.+)$/su

const locate = (projectDir: string, workspace: string) => {
  const root = realpathSync(projectDir)
  const repositoryDir = findRepositoryDir(root)
  const folder = join(root, workspace)
  const realFolder = existsSync(folder) ? realpathSync(folder) : folder
  const isNested = findRepositoryDir(realFolder) !== repositoryDir
  const pathInRepository = relative(repositoryDir, folder)

  return {
    isNested,
    pathInRepository,
    isInside: !pathInRepository.startsWith('..'),
    path: isNested ? workspace : relative(root, realFolder) || '.'
  }
}

export const listTrackedPaths = (projectDir: string, workspace: string) => {
  const { isNested, isInside, path } = locate(projectDir, workspace)

  return isNested && !isInside ? [] : [...new Set([path, workspace])]
}

const listIgnored = async (
  projectDir: string,
  workspaces: readonly string[]
) => {
  const manifests = new Map(
    workspaces.map((workspace) => {
      const { path } = locate(projectDir, workspace)

      return [workspace, `./${path}/package.json`]
    })
  )
  const answer = await git(projectDir, ['check-ignore', '-z', '--stdin'], {
    input: [...manifests.values()]
      .map((manifest) => {
        return `${manifest}\0`
      })
      .join('')
  })
  const files = new Set(answer.toString().split('\0'))

  return workspaces.filter((workspace) => {
    return files.has(manifests.get(workspace) ?? '')
  })
}

const listNested = (projectDir: string, workspaces: readonly string[]) => {
  return workspaces.filter((workspace) => {
    return locate(projectDir, workspace).isNested
  })
}

export const listUntracked = async (
  projectDir: string,
  workspaces: readonly string[]
): Promise<ReadonlySet<string>> => {
  const nested = new Set(listNested(projectDir, workspaces))
  const others = workspaces.filter((workspace) => {
    return !nested.has(workspace)
  })
  const ignored =
    others.length === 0 ? [] : await listIgnored(projectDir, others)

  return nested.union(new Set(ignored))
}

const listLinksOf = async (projectDir: string, commit: string) => {
  const tree = await git(projectDir, [
    'ls-tree',
    '-rz',
    '--full-tree',
    '--end-of-options',
    commit
  ])

  return tree
    .toString()
    .split('\0')
    .flatMap((entry) => {
      return LINK.exec(entry)?.groups?.path ?? []
    })
}

export const listNestedSince = async (
  projectDir: string,
  commit: string,
  workspaces: readonly string[]
): Promise<ReadonlySet<string>> => {
  const nested = listNested(projectDir, workspaces)

  if (nested.length === 0) {
    return new Set()
  }

  const links = await listLinksOf(projectDir, commit)
  const unknown = nested.filter((workspace) => {
    const { pathInRepository } = locate(projectDir, workspace)

    return !links.some((link) => {
      return `${pathInRepository}/`.startsWith(`${link}/`)
    })
  })
  const ignored = await Promise.all(
    unknown.map(async (workspace) => {
      return listIgnored(projectDir, [workspace])
    })
  )

  return new Set(unknown).difference(new Set(ignored.flat()))
}
