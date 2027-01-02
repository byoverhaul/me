const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { after, before, beforeEach, test } = require('node:test')
const { origin, startCms } = require('./owner-session.cjs')

const TOKEN = 'test-agent-token'
const TABLE = '| a | b |\n|---|---|\n| 1 | 2 |'

let cms
let address
let posts

before(async () => {
  process.env.CMS_MCP_TOKEN_SHA256 = createHash('sha256')
    .update(TOKEN)
    .digest('hex')
  cms = await startCms()
  address = await cms.app.getUrl()
  posts = cms.app.get(require('../dist/posts/posts.service').PostsService)
})

beforeEach(() => {
  cms.app
    .get(require('../dist/database/database').Database)
    .connection.exec('DELETE FROM posts')
})

after(async () => {
  delete process.env.CMS_MCP_TOKEN_SHA256
  await cms?.app.close()
})

function send(method, params, headers = {}, url = address) {
  return fetch(`${url}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
}

async function rpc(method, params = {}) {
  const response = await send(method, params)
  const body = await response.text()
  assert.equal(response.status, 200, body)
  const data = body.match(/^data: (\{.*\})$/m)?.[1] ?? body
  const message = JSON.parse(data)
  assert.ok(message.result, body)
  return message.result
}

async function call(name, args = {}) {
  const result = await rpc('tools/call', { name, arguments: args })
  const text = result.content[0].text
  return result.isError ? { error: text } : JSON.parse(text)
}

const createDraft = (fields = {}) =>
  call('create_draft', { title: 'Agent post', markdown: 'Hello.', ...fields })

test('requires the agent token and refuses foreign web origins', async () => {
  for (const Authorization of ['', 'Bearer wrong', `Basic ${TOKEN}`]) {
    const response = await send('tools/list', {}, { Authorization })
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('www-authenticate'), 'Bearer')
    assert.match(response.headers.get('cache-control') ?? '', /\bno-store\b/)
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  }
  const foreign = await send(
    'tools/list',
    {},
    { Origin: 'https://other.example.test' },
  )
  assert.equal(foreign.status, 403)
  assert.match(foreign.headers.get('cache-control') ?? '', /\bno-store\b/)
})

test('sends no-store on SSE responses, rejects unsupported methods, and closes subscriptions', async () => {
  const ok = await send('tools/list', {})
  assert.equal(ok.status, 200)
  assert.match(ok.headers.get('cache-control') ?? '', /\bno-store\b/)
  assert.equal(ok.headers.get('x-content-type-options'), 'nosniff')

  for (const method of ['GET', 'DELETE']) {
    const rejected = await fetch(`${address}/mcp`, {
      method,
      headers: { Authorization: `Bearer ${TOKEN}` },
    })
    assert.equal(rejected.status, 405)
    assert.equal(rejected.headers.get('allow'), 'POST')
    assert.match(rejected.headers.get('cache-control') ?? '', /\bno-store\b/)
  }

  const sub = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': '2026-07-28',
      'MCP-Method': 'subscriptions/listen',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 42,
      method: 'subscriptions/listen',
      params: {
        notifications: { toolsListChanged: true },
        _meta: {
          'io.modelcontextprotocol/protocolVersion': '2026-07-28',
          'io.modelcontextprotocol/clientCapabilities': {},
        },
      },
    }),
  })
  assert.equal(sub.status, 200)
  assert.match(sub.headers.get('cache-control') ?? '', /\bno-store\b/)
  const subBody = await sub.text()
  assert.match(subBody, /"resultType":"complete"/)
})

test('defers JSON parsing past auth and rejects JSON-RPC batches', async () => {
  const unauthBadJson = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid',
  })
  assert.equal(unauthBadJson.status, 401)

  const authBadJson = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    },
    body: '{invalid',
  })
  assert.equal(authBadJson.status, 400)
  assert.match(authBadJson.headers.get('cache-control') ?? '', /\bno-store\b/)
  assert.equal((await authBadJson.json()).error.code, -32700)

  const emptyBody = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    },
    body: '',
  })
  assert.equal(emptyBody.status, 400)
  assert.equal((await emptyBody.json()).error.code, -32600)

  const batch = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    ]),
  })
  assert.equal(batch.status, 400)
  assert.match(batch.headers.get('cache-control') ?? '', /\bno-store\b/)
  const batchPayload = await batch.json()
  assert.equal(batchPayload.error.code, -32600)
  assert.match(batchPayload.error.message, /batching is not supported/i)
})

test('the agent token does not open the admin API', async () => {
  const response = await fetch(`${address}/admin/api/posts`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  })
  assert.equal(response.status, 401)
})

test('offers no way to publish, schedule, or delete', async () => {
  const { tools } = await rpc('tools/list')
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
    'create_draft',
    'get_post',
    'list_posts',
    'update_draft',
  ])
  const createSchema = tools.find((tool) => tool.name === 'create_draft')
  assert.match(
    createSchema.inputSchema.properties.slug.description,
    /lowercase letters.*Made from the title when omitted/,
  )

  const smuggled = await createDraft({
    status: 'published',
    publishAt: '2099-01-01T00:00:00.000Z',
  })
  const stored = smuggled.error ? posts.list().posts : [posts.get(smuggled.id)]
  assert.ok(stored.every((post) => post.status === 'draft'))
})

test('saves a draft the public blog does not show', async () => {
  const draft = await createDraft({
    markdown: '## Why\n\nBecause **it works**.',
    excerpt: 'Short summary',
  })
  assert.equal(draft.status, 'draft')
  assert.equal(draft.slug, 'agent-post')
  assert.equal(draft.publishedAt, null)
  assert.equal(draft.reviewUrl, `${origin}/admin/posts/edit/?id=${draft.id}`)
  assert.equal(posts.get(draft.id).content.content[0].type, 'heading')

  const read = await call('get_post', { id: draft.id })
  assert.equal(read.markdown, '## Why\n\nBecause **it works**.')
  assert.equal(read.bodyEditable, true)
  assert.equal(read.slugLocked, false)
  assert.equal((await call('list_posts', { status: 'draft' })).length, 1)
  assert.equal((await call('list_posts', { status: 'published' })).length, 0)
})

test('paginates list_posts and surfaces slugLocked on unpublished posts', async () => {
  const first = await createDraft({ title: 'First' })
  const second = await createDraft({ title: 'Second' })
  const third = await createDraft({ title: 'Third' })

  const page1 = await call('list_posts', { limit: 2, offset: 0 })
  const page2 = await call('list_posts', { limit: 2, offset: 2 })
  assert.deepEqual(
    page1.map((post) => post.id),
    [third.id, second.id],
  )
  assert.deepEqual(
    page2.map((post) => post.id),
    [first.id],
  )

  const published = posts.changeStatus(first.id, {
    status: 'published',
    updatedAt: first.updatedAt,
  })
  const returned = posts.changeStatus(first.id, {
    status: 'draft',
    updatedAt: published.updatedAt,
  })
  const read = await call('get_post', { id: returned.id })
  assert.equal(read.status, 'draft')
  assert.equal(read.slugLocked, true)
})

test('deduplicates create_draft retries by idempotencyKey and rejects mismatched payloads', async () => {
  const first = await createDraft({
    title: 'Retryable draft',
    markdown: 'Same body.',
    idempotencyKey: 'agent-run:2027-01-02:1',
  })
  const retry = await createDraft({
    title: 'Retryable draft',
    markdown: 'Same body.',
    idempotencyKey: 'agent-run:2027-01-02:1',
  })
  assert.equal(retry.id, first.id)
  assert.equal(posts.list().posts.length, 1)

  const conflict = await createDraft({
    title: 'Different draft',
    markdown: 'Same body.',
    idempotencyKey: 'agent-run:2027-01-02:1',
  })
  assert.match(conflict.error, /already used for a different draft/)
  assert.equal(posts.list().posts.length, 1)

  const badKey = await createDraft({
    idempotencyKey: 'has spaces',
  })
  assert.match(badKey.error, /idempotencyKey/)

  await posts.delete(first.id, first.updatedAt)
  const recreated = await createDraft({
    title: 'Reused after delete',
    markdown: 'Fresh body.',
    idempotencyKey: 'agent-run:2027-01-02:1',
  })
  assert.equal(recreated.title, 'Reused after delete')
  assert.equal(posts.get(recreated.id).title, 'Reused after delete')
})

test('updates only the given fields and rejects stale edits', async () => {
  const draft = await createDraft({ excerpt: 'Keep me' })
  const updated = await call('update_draft', {
    id: draft.id,
    updatedAt: draft.updatedAt,
    markdown: 'New body.',
  })
  assert.equal(updated.title, 'Agent post')
  assert.equal(updated.excerpt, 'Keep me')

  const stale = await call('update_draft', {
    id: draft.id,
    updatedAt: draft.updatedAt,
    title: 'Too late',
  })
  assert.match(stale.error, /changed in another tab/)
  assert.equal(posts.get(draft.id).title, 'Agent post')

  const emptySlug = await call('update_draft', {
    id: updated.id,
    updatedAt: updated.updatedAt,
    slug: '',
  })
  assert.match(emptySlug.error, /lowercase letters/)
  assert.equal(posts.get(draft.id).slug, 'agent-post')
})

test('can write into a blank draft created in the admin editor', async () => {
  const blank = posts.create({
    title: 'Outline',
    excerpt: '',
    coverAssetId: null,
    coverAlt: '',
    ogAssetId: null,
  })
  const read = await call('get_post', { id: blank.id })
  assert.equal(read.markdown, '')
  assert.equal(read.bodyEditable, true)

  const filled = await call('update_draft', {
    id: blank.id,
    updatedAt: blank.updatedAt,
    markdown: '## Draft\n\nFilled in by agent.',
  })
  assert.equal(filled.wordCount, 5)
  assert.equal(
    (await call('get_post', { id: blank.id })).markdown,
    '## Draft\n\nFilled in by agent.',
  )
})

test('cannot change a post once the owner has acted on it', async () => {
  for (const change of [
    { status: 'published' },
    { status: 'scheduled', publishAt: '2099-01-01T00:00:00.000Z' },
  ]) {
    const draft = await createDraft()
    const post = posts.changeStatus(draft.id, {
      ...change,
      updatedAt: draft.updatedAt,
    })
    const result = await call('update_draft', {
      id: post.id,
      updatedAt: post.updatedAt,
      title: 'Changed',
    })
    assert.match(result.error, new RegExp(`this post is ${change.status}`))
    assert.equal(posts.get(post.id).title, 'Agent post')
  }
})

test('explains invalid input and saves nothing', async () => {
  const table = await createDraft({ markdown: `Before\n\n${TABLE}\n\nAfter` })
  assert.match(table.error, /Tables are not supported/)
  const long = await createDraft({ title: 'x'.repeat(201) })
  assert.match(long.error, /200 characters or fewer/)
  const deep = await createDraft({ markdown: '> '.repeat(5000) + 'nested' })
  assert.match(deep.error, /nesting is too deep/)
  const missing = await call('get_post', { id: 999 })
  assert.match(missing.error, /no longer exists/)
  assert.equal(posts.list().posts.length, 0)
})

test('does not overwrite a body that Markdown cannot hold', async () => {
  const draft = await createDraft()
  const src = '/api/assets/3f2b8c1e-5d4a-4e6f-8a7b-9c0d1e2f3a4b/content'
  const attrs = { src, alt: '', width: 8, height: 4, caption: '' }
  cms.app
    .get(require('../dist/database/database').Database)
    .connection.query('UPDATE posts SET content_json = ? WHERE id = ?')
    .run(
      JSON.stringify({ type: 'doc', content: [{ type: 'image', attrs }] }),
      draft.id,
    )
  assert.equal((await call('get_post', { id: draft.id })).bodyEditable, false)
  const result = await call('update_draft', {
    id: draft.id,
    updatedAt: draft.updatedAt,
    markdown: 'Gone',
  })
  assert.match(result.error, /Markdown would lose/)
})

test('is disabled without a token hash and rejects a malformed one', async () => {
  const hash = process.env.CMS_MCP_TOKEN_SHA256
  try {
    process.env.CMS_MCP_TOKEN_SHA256 = ''
    const disabled = await startCms()
    try {
      const url = await disabled.app.getUrl()
      assert.equal((await send('tools/list', {}, {}, url)).status, 404)
      const badJson = await fetch(`${url}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid',
      })
      assert.equal(badJson.status, 404)
    } finally {
      await disabled.app.close()
    }
    process.env.CMS_MCP_TOKEN_SHA256 = TOKEN
    await assert.rejects(startCms(), /CMS_MCP_TOKEN_SHA256/)
    process.env.CMS_MCP_TOKEN_SHA256 = `${hash},`
    await assert.rejects(startCms(), /CMS_MCP_TOKEN_SHA256/)
    process.env.CMS_MCP_TOKEN_SHA256 = Array(5).fill(hash).join(',')
    await assert.rejects(startCms(), /at most 4/)
    process.env.CMS_MCP_TOKEN_SHA256 = createHash('sha256')
      .update('')
      .digest('hex')
    await assert.rejects(startCms(), /empty token/)

    const nextToken = 'rotated-agent-token'
    const nextHash = createHash('sha256').update(nextToken).digest('hex')
    process.env.CMS_MCP_TOKEN_SHA256 = `${nextHash}, ${hash}`
    const rotated = await startCms()
    try {
      const url = await rotated.app.getUrl()
      assert.equal(
        (
          await send(
            'tools/list',
            {},
            { Authorization: `Bearer ${TOKEN}` },
            url,
          )
        ).status,
        200,
      )
      assert.equal(
        (
          await send(
            'tools/list',
            {},
            { Authorization: `Bearer ${nextToken}` },
            url,
          )
        ).status,
        200,
      )
      assert.equal(
        (
          await send(
            'tools/list',
            {},
            { Authorization: 'Bearer other' },
            url,
          )
        ).status,
        401,
      )
    } finally {
      await rotated.app.close()
    }
  } finally {
    process.env.CMS_MCP_TOKEN_SHA256 = hash
  }
})
