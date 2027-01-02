import { findCodeLanguage } from './code-languages'
import { highlightCode } from './highlight'

/** Any code block as the CMS renders it, before or after highlighting. */
const CODE_BLOCK =
  /<pre><code(?: class="language-([^"]+)")?>[\s\S]*?<\/code><\/pre>/g

/**
 * Colors each code block and gives it a bar with its language and a copy
 * button. The button stays hidden until `mountCodeCopy` can make it work.
 */
export function renderCodeBlocks(html: string) {
  return highlightCode(html).replace(
    CODE_BLOCK,
    (block, language: string | undefined) => {
      // An unlisted name comes from the CMS's attribute, so it is escaped.
      const label = language
        ? (findCodeLanguage(language)?.label ?? language)
        : 'Plain text'
      return (
        '<div class="code-block"><div class="code-bar">' +
        `<span class="code-language">${label}</span>` +
        '<span class="code-status" role="status"></span>' +
        '<button class="code-copy" type="button" hidden>Copy code</button>' +
        `</div>${block}</div>`
      )
    },
  )
}
