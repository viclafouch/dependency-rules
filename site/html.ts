import { createHighlighter } from '@tanstack/highlight/core'
import { dockerfile } from '@tanstack/highlight/languages/dockerfile'
import { json } from '@tanstack/highlight/languages/json'
import { shell } from '@tanstack/highlight/languages/shell'
import { ts } from '@tanstack/highlight/languages/ts'
import { yaml } from '@tanstack/highlight/languages/yaml'
import { calloutsExtension } from '@tanstack/markdown/extensions/callouts'
import { renderHtml } from '@tanstack/markdown/html'
import { drawLogos } from './logos.ts'

type Parts = Readonly<Record<string, string>>

const { highlight } = createHighlighter({
  languages: [dockerfile, json, shell, ts, yaml]
})

export const escapeHtml = (text: string) => {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export const printCopyButton = (text: string, label: string, name = '') => {
  return `<button type="button" class="${name}" data-copy="${escapeHtml(text)}">${label}</button>`
}

const colorCode = (code: string, lang = 'text') => {
  const { html } = highlight(code, { lang })

  return html.replace(/^<pre[^>]*><code>/u, '').replace(/<\/code><\/pre>$/u, '')
}

const ROLES = {
  table: 'table',
  thead: 'rowgroup',
  tbody: 'rowgroup',
  tr: 'row',
  th: 'columnheader',
  td: 'cell'
} as const

const keepTableRoles = (html: string) => {
  return Object.entries(ROLES).reduce((text, [tag, role]) => {
    return text.replaceAll(`<${tag}>`, `<${tag} role="${role}">`)
  }, html)
}

const wrapCode = (html: string) => {
  const isLine = !html.trim().includes('\n')
  const kind = isLine ? 'code line' : 'code'
  const text = isLine
    ? html.replaceAll(/--[a-z]+/gu, '<span class="whole">$&</span>')
    : html

  return `<div class="${kind}"><pre tabindex="0"><code>${text}</code></pre><button type="button" class="copy" data-copy>Copy</button></div>`
}

export const printCode = (code: string, lang: string) => {
  return wrapCode(colorCode(code, lang))
}

const CODE_BLOCK =
  /<pre class="tm-code[^"]*"[^>]*><code[^>]*>(?<html>.*?)<\/code><\/pre>/gsu

export const fill = (template: string, parts: Parts) => {
  return template.replaceAll(/<!-- (.+?) -->/gu, (_comment, name: string) => {
    const part = parts[name]

    if (part === undefined) {
      throw new Error(`A page asks for "${name}", and nothing makes it`)
    }

    return part
  })
}

export const renderPage = (markdown: string, blocks: Parts) => {
  const names = Object.keys(blocks)
  const marked = names.reduce((text, name, index) => {
    return text.replace(`<!-- ${name} -->`, `BLOCK${index}BLOCK`)
  }, markdown)
  const html = renderHtml(marked, {
    extensions: [calloutsExtension()],
    highlighter: colorCode
  })

  return names.reduce(
    (page, name, index) => {
      return page.replace(`<p>BLOCK${index}BLOCK</p>`, () => {
        return blocks[name] ?? ''
      })
    },
    keepTableRoles(
      drawLogos(
        html.replaceAll(CODE_BLOCK, (_block, code: string) => {
          return wrapCode(code)
        })
      )
    )
  )
}

const HEADING = /<h2 id="(?<id>[^"]+)"[^>]*>(?<label>.*?)<\/h2>/gu

export const printContents = (html: string) => {
  const links = [...html.matchAll(HEADING)].map(({ groups }) => {
    const label = groups?.label?.replaceAll(/<svg.*?<\/svg>/gu, '') ?? ''

    return `<li><a href="#${groups?.id}">${label}</a></li>`
  })

  return links.length < 2
    ? ''
    : `<nav class="contents" aria-labelledby="contents"><h2 id="contents">On this page</h2><ul role="list">${links.join('')}</ul></nav>`
}
