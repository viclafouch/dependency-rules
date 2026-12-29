import { renderHtml } from '@tanstack/markdown/html'

type Parts = Readonly<Record<string, string>>

export const escapeHtml = (text: string) => {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export const fill = (template: string, parts: Parts) => {
  return template.replaceAll(
    /<!-- ([\w:]+) -->/gu,
    (_comment, name: string) => {
      const part = parts[name]

      if (part === undefined) {
        throw new Error(`A page asks for "${name}", and nothing makes it`)
      }

      return part
    }
  )
}

export const renderPage = (markdown: string, blocks: Parts) => {
  const names = Object.keys(blocks)
  const marked = names.reduce((text, name, index) => {
    return text.replace(`<!-- ${name} -->`, `BLOCK${index}BLOCK`)
  }, markdown)

  return names.reduce((html, name, index) => {
    return html.replace(`<p>BLOCK${index}BLOCK</p>`, () => {
      return blocks[name] ?? ''
    })
  }, renderHtml(marked))
}
