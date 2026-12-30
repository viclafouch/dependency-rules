import type { Needs } from '#src/project/needs.ts'

export type Replacement = {
  with: string
  why?: string
  source?: string
  builtIn?: boolean
  needs?: Needs
  otherwise?: string
  allowFrom?: readonly string[]
}

export type Choices = {
  replace?: Readonly<Record<string, string | Replacement>>
  block?: Readonly<Record<string, string>>
  allow?: readonly (string | { name: string; why: string })[]
}

export type Config = Choices & {
  extends?: readonly string[]
  recommended?: boolean | 'latest'
  newPackages?: 'allow' | 'ask'
  overrides?: readonly (Choices & { workspaces: readonly string[] })[]
}

export type Rule = Partial<Omit<Replacement, 'with'>> & { use?: string }

export type Permission = { isAllowed: true; why?: string }

export type RuleEntry = readonly [string, Rule | Permission]

export const defineConfig = (config: Config) => {
  return config
}
