export const PNPM_ENTRY = 'node_modules/.pnpm-config/plutot/dist/pnpm.cjs'

const SETTING = /^pnpmfile:[ \t]*(?<value>[^\n#]*)(?:#.*)?$/mu
const INDENT_OF_FIRST_ITEM = /^(?:[ \t]*(?:#.*)?\n)*(?<indent>[ \t]*)-/u

const printItems = (files: readonly string[], indent = '  ') => {
  return files
    .map((file) => {
      return `${indent}- ${file.trim()}\n`
    })
    .join('')
}

export const addPnpmfile = (
  settings: string,
  localFiles: readonly string[]
) => {
  const found = SETTING.exec(settings)

  if (found === null) {
    return `${settings}\npnpmfile:\n${printItems([PNPM_ENTRY, ...localFiles])}`
  }

  const [line] = found
  const before = settings.slice(0, found.index)
  const after = settings.slice(found.index + line.length + 1)
  const value = found.groups?.value?.trim() ?? ''

  if (value === '') {
    const indent = INDENT_OF_FIRST_ITEM.exec(after)?.groups?.indent

    return `${before}${line}\n${printItems([PNPM_ENTRY], indent)}${after}`
  }

  const files = value.replaceAll(/^\[|\]$/gu, '').split(',')

  return `${before}pnpmfile:\n${printItems([PNPM_ENTRY, ...files])}${after}`
}
