import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

export const SCRIPT = stripTypeScriptTypes(
  readFileSync(new URL('../assets/page.ts', import.meta.url), 'utf8')
)
export const STYLE = readFileSync(
  new URL('../assets/style.css', import.meta.url),
  'utf8'
)
