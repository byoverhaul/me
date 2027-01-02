require('reflect-metadata')

const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { test } = require('node:test')
const {
  OBJECT_STORAGE,
  ObjectStorageUnavailableError,
} = require('../dist/assets/object-storage')
const { AssetsService } = require('../dist/assets/assets.service')
const { AssetsRepository } = require('../dist/assets/assets.repository')
const {
  readRequestBytes,
  RequestBodyAbortedError,
  RequestBodyTimeoutError,
} = require('../dist/assets/read-request-bytes')
const { TtlCache } = require('../dist/assets/ttl-cache')
const { origin, startCms } = require('./owner-session.cjs')

const VALID_SVG = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 736 414" width="736" height="414">
    <rect width="736" height="414" fill="#FAF7F2"/>
  </svg>`,
)

function makePng(width = 1200, height = 630) {
  const bytes = new Uint8Array(24)
  bytes.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
    0x44, 0x52,
  ])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

async function upload(address, { cookie, refererOrigin, contentType, body }) {
  const headers = {}
  if (cookie) headers.Cookie = cookie
  if (refererOrigin) headers.Origin = refererOrigin
  if (contentType) headers['Content-Type'] = contentType
  return fetch(`${address}/admin/api/assets`, {
    method: 'POST',
    redirect: 'manual',
    headers,
    body,
  })
}

test('reports disabled storage and returns 503 on upload / 404 on content', async (t) => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousFake = process.env.ASSET_STORAGE_FAKE
  delete process.env.ASSET_STORAGE_FAKE
  t.after(() => {
    process.env.NODE_ENV = previousNodeEnv
    process.env.ASSET_STORAGE_FAKE = previousFake
  })

  const cms = await startCms()
  t.after(() => cms.app.close())
  const cookie = await cms.signIn(t)
  const address = await cms.app.getUrl()

  const statusRes = await cms.request('/admin/api/assets/status', { cookie })
  assert.equal(statusRes.status, 200)
  assert.equal((await statusRes.json()).enabled, false)

  const uploadRes = await upload(address, {
    cookie,
    refererOrigin: origin,
    contentType: 'image/svg+xml',
    body: VALID_SVG,
  })
  assert.equal(uploadRes.status, 503)

  const contentRes = await cms.request(
    '/api/assets/01950000-0000-7000-8000-000000000001/content',
  )
  assert.equal(contentRes.status, 404)
})

test('uploads, validates, redirects public GET/HEAD, and cleans up expired assets', async (t) => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousFake = process.env.ASSET_STORAGE_FAKE
  process.env.NODE_ENV = 'test'
  process.env.ASSET_STORAGE_FAKE = 'true'
  t.after(() => {
    process.env.NODE_ENV = previousNodeEnv
    process.env.ASSET_STORAGE_FAKE = previousFake
  })

  const cms = await startCms()
  t.after(() => cms.app.close())
  const cookie = await cms.signIn(t)
  const address = await cms.app.getUrl()
  const storage = cms.app.get(OBJECT_STORAGE)
  const assetsService = cms.app.get(AssetsService)
  const assetsRepo = cms.app.get(AssetsRepository)

  // Auth & origin protection
  assert.equal(
    (
      await upload(address, {
        contentType: 'image/svg+xml',
        body: VALID_SVG,
      })
    ).status,
    401,
  )
  assert.equal(
    (
      await upload(address, {
        cookie,
        refererOrigin: 'https://evil.test',
        contentType: 'image/svg+xml',
        body: VALID_SVG,
      })
    ).status,
    403,
  )

  // Validation failures
  assert.equal(
    (
      await upload(address, {
        cookie,
        refererOrigin: origin,
        contentType: 'text/html',
        body: Buffer.from('<h1>nope</h1>'),
      })
    ).status,
    400,
  )
  assert.equal(
    (
      await upload(address, {
        cookie,
        refererOrigin: origin,
        contentType: 'image/svg+xml',
        body: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script></svg>',
        ),
      })
    ).status,
    400,
  )
  assert.equal(
    (
      await upload(address, {
        cookie,
        refererOrigin: origin,
        contentType: 'image/svg+xml',
        body: Buffer.alloc(600 * 1024, 0x20),
      })
    ).status,
    413,
  )

  // Upload SVG diagram
  const svgRes = await upload(address, {
    cookie,
    refererOrigin: origin,
    contentType: 'image/svg+xml',
    body: VALID_SVG,
  })
  assert.equal(svgRes.status, 201)
  const svgAsset = await svgRes.json()
  assert.equal(svgAsset.mimeType, 'image/svg+xml')
  assert.equal(svgAsset.width, 736)
  assert.equal(svgAsset.height, 414)
  assert.equal(svgAsset.src, `/api/assets/${svgAsset.id}/content`)

  const storedKey = `assets/local/blog/${svgAsset.id}.svg`
  const stored = storage.objects.get(storedKey)
  assert.ok(stored)
  assert.equal(stored.mimeType, 'image/svg+xml; charset=utf-8')
  assert.equal(stored.cacheControl, 'public, max-age=31536000, immutable')

  // Public GET and HEAD redirect to signed RustFS URL
  const getRes = await cms.request(svgAsset.src)
  assert.equal(getRes.status, 302)
  assert.equal(getRes.headers.get('cache-control'), 'public, max-age=3000')
  assert.equal(getRes.headers.get('x-content-type-options'), 'nosniff')
  const location = new URL(getRes.headers.get('location'))
  assert.equal(location.origin, 'https://media.example.test')
  assert.equal(location.pathname, `/me-dev/${storedKey}`)
  assert.match(location.searchParams.get('X-Amz-Signature') ?? '', /^[0-9a-f]{64}$/)

  const headRes = await cms.request(svgAsset.src, { method: 'HEAD' })
  assert.equal(headRes.status, 302)
  assert.equal(headRes.headers.get('cache-control'), 'no-store')
  const headLocation = new URL(headRes.headers.get('location') ?? '')
  assert.equal(headLocation.origin, 'https://media.example.test')
  assert.equal(headLocation.pathname, `/me-dev/${storedKey}`)
  assert.notEqual(
    headLocation.searchParams.get('X-Amz-Signature'),
    location.searchParams.get('X-Amz-Signature'),
  )

  // Missing or malformed ID returns 404
  assert.equal((await cms.request('/api/assets/not-a-uuid/content')).status, 404)
  assert.equal(
    (
      await cms.request(
        '/api/assets/01950000-0000-7000-8000-000000000099/content',
      )
    ).status,
    404,
  )

  // Storage failure returns 503 and marks DB row immediately expired
  storage.failNextPut = true
  const failedRes = await upload(address, {
    cookie,
    refererOrigin: origin,
    contentType: 'image/png',
    body: makePng(),
  })
  assert.equal(failedRes.status, 503)

  // Cleanup removes expired failed row now, and leaves fresh SVG until grace passes
  assert.equal(await assetsService.cleanup(new Date(Date.now() + 1000)), 1)
  assert.ok(assetsRepo.find(svgAsset.id))

  // After 8 days, unreferenced SVG is deleted from storage and DB
  const future = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000)
  assert.equal(await assetsService.cleanup(future), 1)
  assert.equal(assetsRepo.find(svgAsset.id), undefined)
  assert.equal(storage.objects.has(storedKey), false)
  assert.equal((await cms.request(svgAsset.src)).status, 404)
})

test('TtlCache delete during in-flight load does not resurrect stale entries', async () => {
  const cache = new TtlCache(16)
  let resolveFirst
  let loads = 0

  const firstLoad = cache.getOrLoad('get:a', () => {
    loads += 1
    return new Promise((resolve) => {
      resolveFirst = () => resolve({ value: 'stale-url', ttlMs: 60_000 })
    })
  })

  // Evict while first load is still in flight
  cache.delete('get:a')
  resolveFirst()
  assert.equal(await firstLoad, 'stale-url')

  // Next lookup must reload rather than serving the deleted in-flight result
  const fresh = await cache.getOrLoad('get:a', async () => {
    loads += 1
    return { value: 'fresh-url', ttlMs: 60_000 }
  })
  assert.equal(fresh, 'fresh-url')
  assert.equal(loads, 2)
})

test('readRequestBytes handles pre-allocation, premature close, pre-ended stream, and read timeout', async () => {
  function fakeRequest(headers = {}) {
    const req = new EventEmitter()
    req.headers = headers
    req.complete = false
    req.readableEnded = false
    req.destroyed = false
    req.resume = () => {}
    return req
  }

  // Pre-allocated single-buffer read
  const pre = fakeRequest({ 'content-length': '6' })
  const prePromise = readRequestBytes(pre, 16, 1000)
  pre.emit('data', Buffer.from('ab'))
  pre.emit('data', Buffer.from('cdef'))
  pre.complete = true
  pre.emit('end')
  assert.equal(Buffer.from(await prePromise).toString('utf8'), 'abcdef')

  // Already-ended request resolves without hanging
  const ended = fakeRequest()
  ended.readableEnded = true
  assert.equal((await readRequestBytes(ended, 16, 1000)).byteLength, 0)

  // Premature close without 'aborted' rejects with RequestBodyAbortedError
  const closed = fakeRequest()
  const closePromise = readRequestBytes(closed, 16, 1000)
  closed.emit('close')
  await assert.rejects(() => closePromise, RequestBodyAbortedError)

  // Stalled body rejects with RequestBodyTimeoutError
  const stalled = fakeRequest()
  await assert.rejects(
    () => readRequestBytes(stalled, 16, 40),
    RequestBodyTimeoutError,
  )
})

test('deletes unreferenced assets immediately and refuses referenced assets', async (t) => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousFake = process.env.ASSET_STORAGE_FAKE
  process.env.NODE_ENV = 'test'
  process.env.ASSET_STORAGE_FAKE = 'true'
  t.after(() => {
    process.env.NODE_ENV = previousNodeEnv
    process.env.ASSET_STORAGE_FAKE = previousFake
  })

  const cms = await startCms()
  t.after(() => cms.app.close())
  const cookie = await cms.signIn(t)
  const address = await cms.app.getUrl()
  const storage = cms.app.get(OBJECT_STORAGE)
  const assetsService = cms.app.get(AssetsService)
  const assetsRepo = cms.app.get(AssetsRepository)

  const uploaded = await (
    await upload(address, {
      cookie,
      refererOrigin: origin,
      contentType: 'image/png',
      body: makePng(800, 600),
    })
  ).json()

  // Populate presigned URL cache before deletion to ensure eviction
  assert.equal((await cms.request(uploaded.src)).status, 302)

  // Auth & origin protection
  assert.equal(
    (await cms.request(`/admin/api/assets/${uploaded.id}`, { method: 'DELETE' }))
      .status,
    401,
  )
  assert.equal(
    (
      await cms.request(`/admin/api/assets/${uploaded.id}`, {
        method: 'DELETE',
        cookie,
        refererOrigin: 'https://evil.test',
      })
    ).status,
    403,
  )

  // Malformed or unknown ID returns 404
  assert.equal(
    (
      await cms.request('/admin/api/assets/not-a-uuid', {
        method: 'DELETE',
        cookie,
        refererOrigin: origin,
      })
    ).status,
    404,
  )
  assert.equal(
    (
      await cms.request(
        '/admin/api/assets/01950000-0000-7000-8000-000000000099',
        {
          method: 'DELETE',
          cookie,
          refererOrigin: origin,
        },
      )
    ).status,
    404,
  )

  // Unreferenced asset deletes immediately from storage, DB, and URL cache
  const deleteRes = await cms.request(`/admin/api/assets/${uploaded.id}`, {
    method: 'DELETE',
    cookie,
    refererOrigin: origin,
  })
  assert.equal(deleteRes.status, 204)
  assert.equal(storage.objects.size, 0)
  assert.equal(assetsRepo.find(uploaded.id), undefined)
  assert.equal((await cms.request(uploaded.src)).status, 404)

  // Referenced asset cannot be deleted directly (409 Conflict)
  const attached = await (
    await upload(address, {
      cookie,
      refererOrigin: origin,
      contentType: 'image/png',
      body: makePng(1200, 600),
    })
  ).json()
  const postRes = await cms.request('/admin/api/posts', {
    method: 'POST',
    cookie,
    refererOrigin: origin,
    json: { title: 'Post keeping asset', coverAssetId: attached.id },
  })
  assert.equal(postRes.status, 201)

  const conflictRes = await cms.request(`/admin/api/assets/${attached.id}`, {
    method: 'DELETE',
    cookie,
    refererOrigin: origin,
  })
  assert.equal(conflictRes.status, 409)
  assert.equal(storage.objects.size, 1)
  assert.ok(assetsRepo.find(attached.id))

  // Storage failure during direct delete returns 503 and defers for sweeper
  const flaky = await (
    await upload(address, {
      cookie,
      refererOrigin: origin,
      contentType: 'image/png',
      body: makePng(400, 300),
    })
  ).json()
  storage.onDelete = () => {
    throw new ObjectStorageUnavailableError('RustFS unreachable')
  }
  const failRes = await cms.request(`/admin/api/assets/${flaky.id}`, {
    method: 'DELETE',
    cookie,
    refererOrigin: origin,
  })
  assert.equal(failRes.status, 503)
  assert.equal(assetsRepo.find(flaky.id), undefined)
  assert.equal((await cms.request(flaky.src)).status, 404)

  // Once storage recovers, sweeper removes the deferred object
  storage.onDelete = undefined
  const afterBackoff = new Date(Date.now() + 61 * 60 * 1000)
  assert.equal(await assetsService.cleanup(afterBackoff), 1)
  assert.equal(storage.objects.size, 1) // only `attached` remains
})

test('scheduled cleanup catches and logs unexpected repository failures', async () => {
  const failingRepo = {
    claimForDeletion() {
      throw new Error('SQLITE_BUSY')
    },
  }
  const service = new AssetsService(
    failingRepo,
    { delete: async () => {} },
    { enabled: true },
  )
  const logged = []
  service.logger = {
    error: (message, trace) => logged.push({ message, trace }),
  }

  await service.runScheduledCleanup()
  assert.equal(logged.length, 1)
  assert.match(logged[0].message, /Scheduled asset cleanup failed/)
  assert.match(logged[0].trace, /SQLITE_BUSY/)
})
