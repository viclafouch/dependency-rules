const PACKAGE_NAME = String.raw`(?:@[\w.~-]+/)?[\w~-][\w.~-]*`
const VALID_NAME = new RegExp(`^${PACKAGE_NAME}$`, 'u')
const NOT_A_VERSION = String.raw`(?!~|v?\d+(?:\.|$))`
const ASKED_PACKAGE = new RegExp(
  `^(?:(?:${PACKAGE_NAME}@)?npm:${NOT_A_VERSION})?(?<name>${PACKAGE_NAME})(?:@.*)?$`,
  'u'
)
const ALIASED_PACKAGE = new RegExp(
  `^npm:${NOT_A_VERSION}(?<name>${PACKAGE_NAME})(?:@.*)?$`,
  'u'
)
const SSH_ADDRESS = String.raw`(?:git@[\w.-]+|[\w.-]+@[\w-]+(?:\.[\w-]+)+):(?!//|\d+\.\d+\.\d+)`
const LOCKED_PACKAGE = new RegExp(
  `^(?!${SSH_ADDRESS})(?<name>${PACKAGE_NAME})@`,
  'u'
)

export const matchIsPackageName = (text: string) => {
  return VALID_NAME.test(text)
}

export const readAskedName = (argument: string) => {
  return ASKED_PACKAGE.exec(argument)?.groups?.name
}

const ADDRESS = new RegExp(
  String.raw`^(?:${PACKAGE_NAME}@)?(?<address>(?:git\+)?https?://.+)$`,
  'u'
)

export const readAddress = (texts: readonly string[]) => {
  const [address] = texts.flatMap((text) => {
    return ADDRESS.exec(text)?.groups?.address ?? []
  })

  return address === undefined ? {} : { address }
}

export const readAliasedName = (specifier: string) => {
  return ALIASED_PACKAGE.exec(specifier)?.groups?.name
}

export const readLockedName = (version: string) => {
  return LOCKED_PACKAGE.exec(version)?.groups?.name
}
