import type { Dependency } from '#src/project/dependencies.ts'
import { type Committed, readNamesIn } from '#src/project/history.ts'
import { readWorkspaceNames } from '#src/project/workspaces.ts'
import type { Rule } from './config.ts'
import { matchIsAllowed, readRulesOf, type RuleBook } from './rule-book.ts'

export const NOT_APPROVED = {
  why: 'This project approves each new package, and nobody has approved this one.'
} as const satisfies Rule

const LOCAL_FOLDER =
  /^(?:(?:workspace|link|portal):|(?:file:|~\/|\/|[a-z]:[\\/]|\.{1,2}(?:[\\/]|$))(?!.*\.(?:tar|tgz|tar\.gz)$))/iu

export const matchIsApproved = (dependency: Dependency, book: RuleBook) => {
  const { known = null } = book

  return (
    known === null ||
    known.has(dependency.name) ||
    LOCAL_FOLDER.test(dependency.specifier) ||
    matchIsAllowed(dependency, readRulesOf(book, dependency.workspace))
  )
}

type Project = {
  dependencies: readonly Dependency[]
  projectDir: string
  committed: Promise<Committed | null>
  readUncommitted: () => Promise<readonly Dependency[]>
}

const readNames = (dependencies: readonly Dependency[]) => {
  return dependencies.map(({ name }) => {
    return name
  })
}

export const addKnownPackages = async (
  book: RuleBook,
  { dependencies, projectDir, committed, readUncommitted }: Project
): Promise<RuleBook> => {
  const newcomers = dependencies.filter((dependency) => {
    return !matchIsApproved(dependency, book)
  })

  if (newcomers.length === 0) {
    return book
  }

  const last = await committed
  const known =
    last?.hasCommit === true && last.texts.root !== null
      ? await readNamesIn(newcomers, projectDir, last)
      : readNames(await readUncommitted())

  return {
    ...book,
    known: new Set([
      ...(book.known ?? []),
      ...known,
      ...(await readWorkspaceNames(projectDir))
    ])
  }
}
