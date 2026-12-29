export type Version = { major: number; minor: number }

export const OLDEST_VERSION = { major: 0, minor: 0 } as const satisfies Version

const FIRST_VERSION = /^[^\d<]*(?<major>\d+)(?:\.(?<minor>\d+))?/u

export const parseVersion = (
  text: string,
  minorWhenMissing: number
): Version | null => {
  const { major, minor } = FIRST_VERSION.exec(text.trim())?.groups ?? {}

  return major === undefined
    ? null
    : {
        major: Number(major),
        minor: minor === undefined ? minorWhenMissing : Number(minor)
      }
}

export const compareVersions = (first: Version, second: Version) => {
  return first.major === second.major
    ? first.minor - second.minor
    : first.major - second.major
}

const parseVersions = (range: string, minorWhenMissing: number) => {
  return range
    .split('||')
    .flatMap((text) => {
      return text.trim().startsWith('<')
        ? OLDEST_VERSION
        : (parseVersion(text, minorWhenMissing) ?? [])
    })
    .toSorted(compareVersions)
}

export const readOldestVersion = (range: string) => {
  return parseVersions(range, Infinity).at(0) ?? null
}

export const matchSatisfies = (version: Version, needed: string) => {
  const lines = parseVersions(needed, 0)
  const sameMajor = lines.find(({ major }) => {
    return major === version.major
  })
  const newest = lines.at(-1) ?? OLDEST_VERSION

  return sameMajor === undefined
    ? version.major > newest.major
    : version.minor >= sameMajor.minor
}

export const printVersion = ({ major, minor }: Version) => {
  return Number.isFinite(minor) ? `${major}.${minor}` : `${major}`
}
