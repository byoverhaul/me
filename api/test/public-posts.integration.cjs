const assert = require('node:assert/strict')
const { after, before, test } = require('node:test')
const { origin, startCms } = require('./owner-session.cjs')

let cms

before(async () => {
  cms = await startCms()
})

after(async () => {
  await cms?.app.close()
})

test('serves only published and due scheduled posts', async (t) => {
  const cookie = await cms.signIn(t)
  const write = (path, method, json) =>
    cms.request(`/admin/api/posts${path}`, {
      cookie,
      method,
      json,
      refererOrigin: origin,
    })
  const create = async (title, text, excerpt = '') =>
    (
      await write('', 'POST', {
        title,
        excerpt,
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
        },
      })
    ).json()
  const setStatus = async (post, status, publishAt) =>
    (
      await write(`/${post.id}/status`, 'PUT', {
        status,
        publishAt,
        updatedAt: post.updatedAt,
      })
    ).json()

  await create('Draft only', 'Hidden')
  const live = await setStatus(
    await create('Live post', 'Visible <b>'),
    'published',
  )
  const publishAt = new Date(Date.now() + 60_000).toISOString()
  await setStatus(
    await create('Later', 'Body text ignored for excerpt', 'Explicit summary'),
    'scheduled',
    publishAt,
  )
  await setStatus(
    await setStatus(await create('Old', 'Gone'), 'published'),
    'archived',
  )

  const list = await cms.request('/api/posts')
  assert.equal(list.status, 200)
  const { posts } = await list.json()
  assert.deepEqual(
    posts.map((post) => post.slug),
    ['live-post'],
  )
  assert.equal(posts[0].excerpt, 'Visible <b>')
  assert.equal(posts[0].readingMinutes, 1)
  assert.equal(posts[0].html, undefined)

  const article = await (await cms.request('/api/posts/live-post')).json()
  assert.equal(article.html, '<p>Visible &lt;b&gt;</p>')
  assert.equal(article.publishedAt, live.publishedAt)
  for (const slug of ['draft-only', 'later', 'old', 'missing']) {
    assert.equal((await cms.request(`/api/posts/${slug}`)).status, 404)
  }

  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(publishAt) })
  const due = await (await cms.request('/api/posts')).json()
  assert.deepEqual(
    due.posts.map((post) => post.slug),
    ['later', 'live-post'],
  )
  assert.equal(due.total, 2)
  assert.equal(due.posts[0].excerpt, 'Explicit summary')
  assert.equal(due.posts[1].excerpt, 'Visible <b>')
  assert.equal((await cms.request('/api/posts/later')).status, 200)

  const pageOne = await (await cms.request('/api/posts?limit=1&offset=0')).json()
  assert.deepEqual(
    pageOne.posts.map((post) => post.slug),
    ['later'],
  )
  assert.equal(pageOne.total, 2)

  const pageTwo = await (await cms.request('/api/posts?limit=1&offset=1')).json()
  assert.deepEqual(
    pageTwo.posts.map((post) => post.slug),
    ['live-post'],
  )
  assert.equal(pageTwo.total, 2)

  assert.equal((await cms.request('/api/posts?limit=0')).status, 400)
  assert.equal((await cms.request('/api/posts?limit=101')).status, 400)
  assert.equal((await cms.request('/api/posts?offset=abc')).status, 400)
})
