import { describe, expect, test } from 'bun:test'
import { highlightCode, syntaxTokens } from './highlight'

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

describe('syntaxTokens', () => {
  const read = (code: string, language: string) =>
    syntaxTokens(code, language).map(({ from, to, className }) => [
      code.slice(from, to),
      className,
    ])

  test('points at the source text, past characters HTML escapes', () => {
    const tokens = read(`if (a < 1 && b > "'&amp;") return 2`, 'ts')
    expect(tokens).toContainEqual([`"'&amp;"`, 'hljs-string'])
    expect(tokens).toContainEqual(['return', 'hljs-keyword'])
    expect(tokens).toContainEqual(['2', 'hljs-number'])
  })

  test('keeps the innermost class where syntax nests', () => {
    expect(read('`a${1}`', 'ts')).toEqual([
      ['`a', 'hljs-string'],
      ['${', 'hljs-subst'],
      ['1', 'hljs-number'],
      ['}', 'hljs-subst'],
      ['`', 'hljs-string'],
    ])
    expect(read('[true]', 'json')).toContainEqual(['true', 'hljs-literal'])
  })

  test('finds nothing in an unknown language', () => {
    expect(syntaxTokens('const a = 1', 'not-a-language')).toEqual([])
  })
})
