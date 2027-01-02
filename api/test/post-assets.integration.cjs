require('reflect-metadata')

const assert = require('node:assert/strict')
const { test } = require('node:test')
const { AssetsRepository } = require('../dist/assets/assets.repository')
const { AssetsService } = require('../dist/assets/assets.service')
const {
  OBJECT_STORAGE,
  ObjectStorageUnavailableError,
} = require('../dist/assets/object-storage')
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

test('attaches inline, cover, and OG assets to posts and releases them on removal/delete', async (t) => {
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
  const assetsRepo = cms.app.get(AssetsRepository)
  const assetsService = cms.app.get(AssetsService)
  const storage = cms.app.get(OBJECT_STORAGE)

  async function uploadAsset(contentType, body) {
    const response = await fetch(`${address}/admin/api/assets`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: origin,
        'Content-Type': contentType,
      },
      body,
    })
    assert.equal(response.status, 201)
    return response.json()
  }

  const diagram = await uploadAsset('image/svg+xml', VALID_SVG)
  const cover = await uploadAsset('image/png', makePng(1200, 600))
  const og = await uploadAsset('image/png', makePng(1200, 630))

  // Newly uploaded unattached assets carry a grace expiry
  assert.ok(assetsRepo.find(diagram.id).expiresAt)

  // Reject missing asset reference
  const missingRes = await cms.request('/admin/api/posts', {
    method: 'POST',
    cookie,
    refererOrigin: origin,
    json: {
      title: 'Missing asset',
      coverAssetId: '01950000-0000-7000-8000-000000000099',
    },
  })
  assert.equal(missingRes.status, 400)

  // Reject SVG as OG social card
  const svgOgRes = await cms.request('/admin/api/posts', {
    method: 'POST',
    cookie,
    refererOrigin: origin,
    json: {
      title: 'SVG OG',
      ogAssetId: diagram.id,
    },
  })
  assert.equal(svgOgRes.status, 400)
  assert.match((await svgOgRes.json()).message, /PNG or JPEG/)

  // Create post with inline diagram + cover + OG card
  const createRes = await cms.request('/admin/api/posts', {
    method: 'POST',
    cookie,
    refererOrigin: origin,
    json: {
      title: 'RustFS Architecture',
      slug: 'rustfs-architecture',
      coverAssetId: cover.id,
      coverAlt: 'RustFS gateway diagram',
      ogAssetId: og.id,
      content: {
        type: 'doc',
        content: [
          {
            type: 'image',
            attrs: {
              src: diagram.src,
              alt: 'Flow from Astro to RustFS',
              width: diagram.width,
              height: diagram.height,
              caption: 'FIG. 01 · signed asset delivery',
            },
          },
        ],
      },
    },
  })
  assert.equal(createRes.status, 201)
  let post = await createRes.json()
  assert.equal(post.coverImage.id, cover.id)
  assert.equal(post.coverImage.alt, 'RustFS gateway diagram')
  assert.equal(post.ogImage.id, og.id)

  // Attached assets are protected from cleanup (expiresAt cleared)
  assert.equal(assetsRepo.find(diagram.id).expiresAt, null)
  assert.equal(assetsRepo.find(cover.id).expiresAt, null)
  assert.equal(assetsRepo.find(og.id).expiresAt, null)

  // Publish and check public API response
  const pubStatus = await cms.request(`/admin/api/posts/${post.id}/status`, {
    method: 'PUT',
    cookie,
    refererOrigin: origin,
    json: { status: 'published', updatedAt: post.updatedAt },
  })
  assert.equal(pubStatus.status, 200)
  post = await pubStatus.json()

  const publicRes = await cms.request('/api/posts/rustfs-architecture')
  assert.equal(publicRes.status, 200)
  const publicPost = await publicRes.json()
  assert.equal(publicPost.coverImage.src, cover.src)
  assert.equal(publicPost.coverImage.alt, 'RustFS gateway diagram')
  assert.equal(publicPost.ogImage.src, og.src)
  assert.match(publicPost.html, /<figure data-blog-image="">/)
  assert.match(publicPost.html, /FIG\. 01 · signed asset delivery/)

  // Detach cover image -> cover is deleted immediately from DB & storage; diagram + og stay protected
  const updateRes = await cms.request(`/admin/api/posts/${post.id}`, {
    method: 'PUT',
    cookie,
    refererOrigin: origin,
    json: {
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      content: post.content,
      coverAssetId: null,
      ogAssetId: og.id,
      updatedAt: post.updatedAt,
    },
  })
  assert.equal(updateRes.status, 200)
  post = await updateRes.json()
  assert.equal(post.coverImage, null)
  assert.equal(assetsRepo.find(cover.id), undefined)
  assert.equal((await cms.request(cover.src)).status, 404)
  assert.equal(storage.objects.size, 2)
  assert.equal(assetsRepo.find(diagram.id).expiresAt, null)
  assert.equal(assetsRepo.find(og.id).expiresAt, null)

  // Unpublish & delete post -> remaining assets are deleted immediately from DB & storage
  const unpubRes = await cms.request(`/admin/api/posts/${post.id}/status`, {
    method: 'PUT',
    cookie,
    refererOrigin: origin,
    json: { status: 'draft', updatedAt: post.updatedAt },
  })
  assert.equal(unpubRes.status, 200)
  post = await unpubRes.json()

  const delRes = await cms.request(
    `/admin/api/posts/${post.id}?updatedAt=${post.updatedAt}`,
    {
      method: 'DELETE',
      cookie,
      refererOrigin: origin,
    },
  )
  assert.equal(delRes.status, 204)
  assert.equal(assetsRepo.find(diagram.id), undefined)
  assert.equal(assetsRepo.find(og.id), undefined)
  assert.equal(storage.objects.size, 0)
})

test('preserves shared assets until last post detaches and defers purge when storage is down', async (t) => {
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
  const assetsRepo = cms.app.get(AssetsRepository)
  const assetsService = cms.app.get(AssetsService)
  const storage = cms.app.get(OBJECT_STORAGE)

  async function uploadAsset(contentType, body) {
    const response = await fetch(`${address}/admin/api/assets`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: origin,
        'Content-Type': contentType,
      },
      body,
    })
    assert.equal(response.status, 201)
    return response.json()
  }

  const shared = await uploadAsset('image/png', makePng(1200, 600))
  const postA = await (
    await cms.request('/admin/api/posts', {
      method: 'POST',
      cookie,
      refererOrigin: origin,
      json: { title: 'Post A', coverAssetId: shared.id },
    })
  ).json()
  const postB = await (
    await cms.request('/admin/api/posts', {
      method: 'POST',
      cookie,
      refererOrigin: origin,
      json: { title: 'Post B', coverAssetId: shared.id },
    })
  ).json()

  // Deleting Post A must keep the shared asset alive for Post B
  assert.equal(
    (
      await cms.request(
        `/admin/api/posts/${postA.id}?updatedAt=${postA.updatedAt}`,
        { method: 'DELETE', cookie, refererOrigin: origin },
      )
    ).status,
    204,
  )
  assert.ok(assetsRepo.find(shared.id))
  assert.equal(storage.objects.size, 1)

  // Detaching from Post B while RustFS is down still saves Post B and defers deletion
  storage.onDelete = () => {
    throw new ObjectStorageUnavailableError('RustFS offline')
  }
  const updateB = await cms.request(`/admin/api/posts/${postB.id}`, {
    method: 'PUT',
    cookie,
    refererOrigin: origin,
    json: {
      title: postB.title,
      slug: postB.slug,
      excerpt: postB.excerpt,
      content: postB.content,
      coverAssetId: null,
      ogAssetId: null,
      updatedAt: postB.updatedAt,
    },
  })
  assert.equal(updateB.status, 200)
  assert.equal(assetsRepo.find(shared.id), undefined)
  assert.equal(storage.objects.size, 1)

  // Background sweeper removes the deferred object once RustFS recovers
  storage.onDelete = undefined
  const afterBackoff = new Date(Date.now() + 61 * 60 * 1000)
  assert.equal(await assetsService.cleanup(afterBackoff), 1)
  assert.equal(storage.objects.size, 0)
})

test('prevents attaching or serving assets during failed uploads and concurrent cleanup', async (t) => {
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
  const assetsService = cms.app.get(AssetsService)
  const storage = cms.app.get(OBJECT_STORAGE)

  async function uploadAsset(contentType, body) {
    return fetch(`${address}/admin/api/assets`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: origin,
        'Content-Type': contentType,
      },
      body,
    })
  }

  // 1. Failed put leaves row hidden from public serving and post attachment, then cleanup sweeps it
  storage.failNextPut = true
  const failedRes = await uploadAsset('image/png', makePng())
  assert.equal(failedRes.status, 503)
  assert.equal(await assetsService.cleanup(new Date(Date.now() + 1000)), 1)

  // 2. Concurrent attach while cleanup is mid-flight inside storage.delete() is rejected
  const expiring = await (await uploadAsset('image/png', makePng())).json()
  let releaseDelete
  let deleteStarted
  const deleteStartedPromise = new Promise((resolve) => {
    deleteStarted = resolve
  })
  storage.onDelete = async () => {
    deleteStarted()
    await new Promise((resolve) => {
      releaseDelete = resolve
    })
  }

  const future = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000)
  const cleanupPromise = assetsService.cleanup(future)
  await deleteStartedPromise

  // Asset is already claimed as `deleting`: public route 404s and post create rejects it
  assert.equal((await cms.request(expiring.src)).status, 404)
  const attachDuringCleanup = await cms.request('/admin/api/posts', {
    method: 'POST',
    cookie,
    refererOrigin: origin,
    json: { title: 'Race post', coverAssetId: expiring.id },
  })
  assert.equal(attachDuringCleanup.status, 400)

  // Concurrent overlapping cleanup call is a no-op
  assert.equal(await assetsService.cleanup(future), 0)

  releaseDelete()
  storage.onDelete = undefined
  assert.equal(await cleanupPromise, 1)

  // 3. Poison-pill delete error defers one asset without starving subsequent deletes
  const first = await (await uploadAsset('image/png', makePng())).json()
  const second = await (await uploadAsset('image/png', makePng())).json()
  let failedOnce = false
  storage.onDelete = (key) => {
    if (!failedOnce && key.includes(first.id)) {
      failedOnce = true
      throw new Error('AccessDenied')
    }
  }
  const t1 = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000)
  assert.equal(await assetsService.cleanup(t1), 1)
  assert.equal(storage.objects.size, 1)

  storage.onDelete = undefined
  const t2 = new Date(t1.getTime() + 61 * 60 * 1000)
  assert.equal(await assetsService.cleanup(t2), 1)
  assert.equal(storage.objects.size, 0)
})
