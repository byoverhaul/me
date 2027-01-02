import { describe, expect, test } from 'bun:test'
import { highlightCode } from './highlight'

const block = (language: string, code: string) =>
  `<pre><code class="language-${language}">${code}</code></pre>`

describe('highlightCode', () => {
  test('marks the syntax of every block with a known language', () => {
    const html = highlightCode(
      `<p>const</p>${block('ts', 'const a = 1')}${block('json', '{}')}`,
    )
    expect(html).toContain('<p>const</p>')
    expect(html).toContain('<span class="hljs-keyword">const</span>')
    expect(html).toContain('<span class="hljs-number">1</span>')
    expect(html).toContain('<span class="hljs-punctuation">{</span>')
  })

  test('keeps markup in code escaped, once', () => {
    const html = highlightCode(block('ts', '// &lt;img src=x&gt; &amp;lt;'))
    expect(html).toContain('// &lt;img src=x&gt; &amp;lt;')
    expect(html).not.toContain('<img')
  })

  test('leaves plain and unknown blocks alone', () => {
    const plain = '<pre><code>const a = 1</code></pre>'
    const unknown = block('not-a-language', 'const a = 1')
    expect(highlightCode(plain + unknown)).toBe(plain + unknown)
  })
})
