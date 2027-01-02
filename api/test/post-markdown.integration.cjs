const assert = require('node:assert/strict')
const { test } = require('node:test')
const { InvalidPostContent } = require('../dist/posts/post-content')
const {
  markdownToPostContent,
  postContentToMarkdown,
} = require('../dist/posts/post-markdown')

const ARTICLE = `## Section

Some **bold**, *italic*, ~~old~~ and \`code\` with a [link](https://example.com).

- one
  - nested
- two

3. three
4. four

> quoted

\`\`\`ts
const a: Array<string> = []
\`\`\`

---

Tom & Jerry, 1 < 2`

test('converts supported Markdown to the HTML readers get', () => {
  const { html } = markdownToPostContent(ARTICLE)
  for (const expected of [
    '<h2>Section</h2>',
    '<strong>bold</strong>',
    '<em>italic</em>',
    '<s>old</s>',
    'href="https://example.com"',
    '<ol start="3">',
    '<blockquote><p>quoted</p></blockquote>',
    '<code class="language-ts">const a: Array&lt;string&gt; = []</code>',
    '<p>Tom &amp; Jerry, 1 &lt; 2</p>',
  ]) {
    assert.ok(html.includes(expected), `missing ${expected} in ${html}`)
  }
})

test('round-trips supported content without changes', () => {
  const { json } = markdownToPostContent(ARTICLE)
  const result = postContentToMarkdown(json)
  assert.equal(result.lossless, true)
  assert.deepEqual(markdownToPostContent(result.markdown).json, json)
})

test('rejects Markdown that would be dropped or changed', () => {
  const table = '| a | b |\n|---|---|\n| 1 | 2 |'
  for (const [source, message] of [
    [`before\n\n${table}\n\nafter`, /Tables/],
    [`> quoted\n>\n> ${table.replaceAll('\n', '\n> ')}`, /Tables/],
    ['# Title', /level 2, 3, or 4/],
    ['##### Deep', /level 2, 3, or 4/],
    ['text ![alt](https://example.com/a.png)', /Images/],
    ['- item\n  - ![alt](https://example.com/a.png)', /Images/],
    ['- [ ] todo', /Task lists/],
    ['<div>hi</div>', /HTML/],
    ['a <span>b</span>', /HTML/],
    ['[x](javascript:alert(1))', /Links must start/],
  ]) {
    assert.throws(
      () => markdownToPostContent(source),
      (error) =>
        error instanceof InvalidPostContent && message.test(error.message),
      source,
    )
  }
})

test('reports content Markdown cannot hold as lossy', () => {
  const image = {
    type: 'image',
    attrs: {
      src: '/api/assets/3f2b8c1e-5d4a-4e6f-8a7b-9c0d1e2f3a4b/content',
      alt: 'Diagram',
      width: 800,
      height: 400,
      caption: '',
    },
  }
  const text = { type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }
  const result = postContentToMarkdown({ type: 'doc', content: [text, image] })
  assert.equal(result.lossless, false)
})
