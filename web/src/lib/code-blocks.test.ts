import { describe, expect, test } from 'bun:test'
import { renderCodeBlocks } from './code-blocks'

const count = (html: string, part: string) => html.split(part).length - 1

describe('renderCodeBlocks', () => {
  test('labels and colors each block on its own', () => {
    const html = renderCodeBlocks(
      '<p>a</p><pre><code class="language-ts">const a = 1</code></pre>' +
        '<p>b</p><pre><code class="language-sh">ls</code></pre>',
    )
    expect(count(html, '<div class="code-block">')).toBe(2)
    expect(html).toContain('<span class="code-language">TypeScript</span>')
    expect(html).toContain('<span class="code-language">Bash</span>')
    expect(html).toContain('<span class="hljs-keyword">const</span>')
    expect(html).toContain('</pre></div><p>b</p>')
  })

  test('labels blocks with no language or an unlisted one', () => {
    const html = renderCodeBlocks(
      '<pre><code>a</code></pre><pre><code class="language-x&lt;y">b</code></pre>',
    )
    expect(html).toContain('<span class="code-language">Plain text</span>')
    expect(html).toContain('<span class="code-language">x&lt;y</span>')
  })

  test('hides the copy button until a script enables it', () => {
    const html = renderCodeBlocks('<pre><code>a</code></pre>')
    expect(html).toContain('type="button" hidden>')
  })

  test('leaves inline code alone', () => {
    const html = '<p><code>a</code></p>'
    expect(renderCodeBlocks(html)).toBe(html)
  })
})
