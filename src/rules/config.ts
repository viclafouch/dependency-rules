import type { Needs } from '#src/project/needs.ts'

export type Rule = {
  use?: string
  builtIn?: boolean
  needs?: Needs
  otherwise?: string
  why?: string
  source?: string
  allowIn?: readonly string[]
  allowFrom?: readonly string[]
}
export type Rules = Readonly<Record<string, Rule | 'allow'>>

export type Config = {
  extends?: readonly string[]
  allowOnly?: readonly string[]
  rules?: Rules
}

export const defineConfig = (config: Config) => {
  return config
}
