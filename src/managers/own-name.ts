import { registerHooks, type ResolveHookSync } from 'node:module'

const resolveOwnNameOnFreshClone: ResolveHookSync = (
  specifier,
  context,
  nextResolve
) => {
  return specifier === 'plutot'
    ? { shortCircuit: true, url: new URL('index.mjs', import.meta.url).href }
    : nextResolve(specifier, context)
}

export const resolveOwnName = () => {
  registerHooks({ resolve: resolveOwnNameOnFreshClone })
}
