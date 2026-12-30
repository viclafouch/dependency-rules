import { describeOldNode } from './oldest-node.ts'
import type { Lockfile, PreResolutionParams } from './pnpm-hooks.ts'

const oldNode = describeOldNode()

const checkInstall = {
  preResolution: async (params: PreResolutionParams) => {
    const { rememberInstall } = await import('./pnpm-hooks.ts')

    rememberInstall(params)
  },
  afterAllResolved: async (lockfile: Lockfile) => {
    const { refuseInstall } = await import('./pnpm-hooks.ts')

    return refuseInstall(lockfile)
  }
}

const letEverythingIn = {
  afterAllResolved: (lockfile: Lockfile) => {
    console.warn(
      `plutot did not check this install: ${oldNode}. Run \`plutot check\` on a newer one.`
    )

    return lockfile
  }
}

export const hooks = oldNode === null ? checkInstall : letEverythingIn
