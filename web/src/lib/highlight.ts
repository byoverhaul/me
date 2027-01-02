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
