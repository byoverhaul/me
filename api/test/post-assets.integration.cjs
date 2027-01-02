require('reflect-metadata')

const assert = require('node:assert/strict')
const { test } = require('node:test')
const { AssetsRepository } = require('../dist/assets/assets.repository')
const { AssetsService } = require('../dist/assets/assets.service')
const { OBJECT_STORAGE } = require('../dist/assets/object-storage')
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

  // Detach cover image -> cover gets grace expiry; diagram + og stay protected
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
  assert.ok(assetsRepo.find(cover.id).expiresAt)
  assert.equal(assetsRepo.find(diagram.id).expiresAt, null)

  // Unpublish & delete post -> remaining assets get grace expiry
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
  assert.ok(assetsRepo.find(diagram.id).expiresAt)
  assert.ok(assetsRepo.find(og.id).expiresAt)

  // Cleanup after grace window removes all 3 orphaned assets from DB and storage
  const future = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000)
  assert.equal(await assetsService.cleanup(future), 3)
  assert.equal(storage.objects.size, 0)
})
