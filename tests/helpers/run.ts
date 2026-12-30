import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { delimiter, join } from 'node:path'
import { text } from 'node:stream/consumers'

const LATEST_BIN = join(import.meta.dirname, '../../node_modules/.bin')
const PATH = [
  process.env.MANAGERS_BIN ?? LATEST_BIN,
  ...(process.env.PATH ?? '').split(delimiter).filter((folder) => {
    return folder !== LATEST_BIN
  })
].join(delimiter)

export const { MANAGER_NAME } = process.env

export type Sandbox = { folder: string; registry: string }

export type RunParams = {
  command: string
  cwd: string
  sandbox: Sandbox
  isCi?: boolean
}

export const run = async ({
  command,
  cwd,
  sandbox,
  isCi = false
}: RunParams) => {
  const { folder, registry } = sandbox
  const child = spawn('sh', ['-c', `exec 2>&1; ${command}`], {
    cwd,
    env: {
      ...process.env,
      CI: isCi ? 'true' : undefined,
      GITHUB_ACTIONS: undefined,
      NODE_ENV: '',
      PATH,
      XDG_CACHE_HOME: join(folder, 'cache'),
      XDG_CONFIG_HOME: join(folder, 'config'),
      XDG_DATA_HOME: join(folder, 'data'),
      BUN_INSTALL_CACHE_DIR: join(folder, 'cache/bun'),
      npm_config_cache: join(folder, 'cache/npm'),
      npm_config_userconfig: join(folder, 'npmrc'),
      npm_config_registry: registry,
      npm_config_store_dir: join(folder, 'cache/pnpm-store'),
      pnpm_config_cache_dir: join(folder, 'cache/pnpm'),
      pnpm_config_registry: registry,
      pnpm_config_store_dir: join(folder, 'cache/pnpm-store')
    }
  })
  const [output] = await Promise.all([text(child.stdout), once(child, 'close')])

  return { hasSucceeded: child.exitCode === 0, output }
}
