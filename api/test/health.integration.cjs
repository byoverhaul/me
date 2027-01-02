require('reflect-metadata')

const assert = require('node:assert/strict')
const { test } = require('node:test')
const { createApp } = require('../dist/app')
const { DEFAULT_API_PORT, parseListenPort } = require('../dist/common/constants')

test('parses valid listen ports and rejects malformed values', () => {
  assert.equal(parseListenPort(undefined), DEFAULT_API_PORT)
  assert.equal(parseListenPort(''), DEFAULT_API_PORT)
  assert.equal(parseListenPort(' 4000 '), 4000)
  assert.throws(() => parseListenPort('0'), /PORT/)
  assert.throws(() => parseListenPort('65536'), /PORT/)
  assert.throws(() => parseListenPort('abc'), /PORT/)
})

test('serves a health check over HTTP', async (t) => {
  process.env.CMS_ORIGIN = 'https://cms.example.test'
  process.env.CMS_GITHUB_CLIENT_ID = 'test-client'
  process.env.CMS_GITHUB_CLIENT_SECRET = 'test-secret'
  process.env.CMS_GITHUB_OWNER_ID = '157324525'
  const app = await createApp(false)
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')

  const response = await fetch(`${await app.getUrl()}/healthz`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok' })
})
