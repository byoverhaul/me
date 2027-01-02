import hljs from 'highlight.js/lib/common'

/** A code block with a language, as the CMS renders it. Its text is escaped. */
const CODE_BLOCK =
  /(<pre><code class="language-([^"]+)">)([^<]*)(<\/code><\/pre>)/g

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
}

function unescape(text: string) {
  return text.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity])
}

/**
 * Wraps the syntax of each code block in `hljs-*` spans for a theme to color.
 * Blocks with no language, or one highlight.js does not know, stay as they are.
 */
export function highlightCode(html: string) {
  return html.replace(
    CODE_BLOCK,
    (block, open: string, language: string, code: string, close: string) => {
      if (!hljs.getLanguage(language)) return block
      const { value } = hljs.highlight(unescape(code), { language })
      return open + value + close
    },
  )
}

export interface SyntaxToken {
  from: number
  to: number
  className: string
}

const MARKUP = /<span class="([^"]+)">|<\/span>|([^<]+)/g

/**
 * The same syntax as flat ranges of `code`, for an editor that owns its DOM.
 * A range carries only its innermost class, and no class nests in another.
 */
export function syntaxTokens(code: string, language: string): SyntaxToken[] {
  if (!hljs.getLanguage(language)) return []
  const tokens: SyntaxToken[] = []
  const open: string[] = []
  let offset = 0
  for (const [tag, opened, text] of hljs
    .highlight(code, { language })
    .value.replace(/&#x27;/g, '&#39;')
    .matchAll(MARKUP)) {
    const outer = open.at(-1)
    if (text !== undefined) {
      const to = offset + unescape(text).length
      if (outer) tokens.push({ from: offset, to, className: outer })
      offset = to
    } else if (tag === '</span>') {
      open.pop()
    } else {
      // JSON nests a keyword in its literals; a literal is what it is.
      open.push(outer === 'hljs-literal' ? outer : opened)
    }
  }
  return tokens
}
