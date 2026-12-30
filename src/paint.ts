import { styleText } from 'node:util'

const KINDS = [
  { kind: 'refused', line: /^✗ .*$/u },
  { kind: 'instead', line: /^ {2}Use instead: .*$/u },
  { kind: 'allowed', line: /^✓ .*$/u },
  { kind: 'detail', line: /^ {2}(?:Why|Source|Allowed in|Allowed from): .*$/u }
] as const

type Kind = (typeof KINDS)[number]['kind']

const COLORS = {
  refused: 'red',
  instead: 'green',
  allowed: 'green',
  detail: 'dim'
} as const satisfies Record<Kind, string>

export const mapLines = (
  text: string,
  change: (line: string, kind: Kind) => string
) => {
  return text
    .split('\n')
    .map((line) => {
      const found = KINDS.find((candidate) => {
        return candidate.line.test(line)
      })

      return found === undefined ? line : change(line, found.kind)
    })
    .join('\n')
}

export const paint = (text: string) => {
  return mapLines(text, (line, kind) => {
    return styleText(COLORS[kind], line)
  })
}
