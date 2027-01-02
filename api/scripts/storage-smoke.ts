import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { blogAssetObjectKey } from '../src/assets/asset-inspector'
import { readAssetStorageConfig } from '../src/assets/asset-storage.config'
import { S3ObjectStorage } from '../src/assets/s3-object-storage'

const config = readAssetStorageConfig()
if (!config.enabled) {
  console.error(
    'STORAGE_* variables are not configured. Set them in .env before running the live smoke test.',
  )
  process.exit(1)
}

const storage = new S3ObjectStorage(config)
const id = randomUUID()
const key = blogAssetObjectKey(config.objectPrefix, id, 'image/svg+xml')
const payload = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 736 414" width="736" height="414">
  <rect width="736" height="414" fill="#FAF7F2"/>
</svg>`,
)

function publicBucketUrl(objectKey = ''): string {
  const base = new URL(config.publicEndpoint)
  if (config.forcePathStyle) {
    return `${base.origin}/${config.bucket}/${objectKey}`
  }
  return `${base.protocol}//${config.bucket}.${base.host}/${objectKey}`
}

try {
  console.log(`1. PUT ${config.bucket}/${key} via ${config.endpoint}`)
  await storage.put({
    key,
    bytes: payload,
    mimeType: 'image/svg+xml; charset=utf-8',
    cacheControl: 'public, max-age=31536000, immutable',
  })

  console.log('2. HEAD via API client')
  const meta = await storage.stat(key)
  assert.ok(meta, 'Expected uploaded object metadata')
  assert.equal(meta.byteSize, payload.byteLength)

  console.log(`3. Presigned GET via ${config.publicEndpoint}`)
  const signedGet = await storage.presignGet(key, 300)
  const getRes = await fetch(signedGet)
  assert.equal(getRes.status, 200, `Expected 200 on signed GET, got ${getRes.status}`)
  const body = Buffer.from(await getRes.arrayBuffer())
  assert.deepEqual(body, payload)

  const nosniff = getRes.headers.get('x-content-type-options')
  const csp = getRes.headers.get('content-security-policy')
  if (nosniff?.toLowerCase() !== 'nosniff') {
    console.warn(
      '   WARN: Direct object GET is missing `X-Content-Type-Options: nosniff` (configure on edge-traefik).',
    )
  }
  if (!csp) {
    console.warn(
      "   WARN: Direct object GET is missing `Content-Security-Policy` (recommend `default-src 'none'; style-src 'unsafe-inline'; sandbox`).",
    )
  }

  console.log(`4. Presigned HEAD via ${config.publicEndpoint}`)
  const signedHead = await storage.presignHead(key, 300)
  const headRes = await fetch(signedHead, { method: 'HEAD' })
  assert.equal(headRes.status, 200, `Expected 200 on signed HEAD, got ${headRes.status}`)

  console.log('5. Anonymous bucket listing rejection check')
  const listUrl = publicBucketUrl()
  const listRes = await fetch(listUrl)
  assert.equal(
    listRes.status,
    403,
    `Expected 403 on anonymous bucket listing, got ${listRes.status}`,
  )

  const unsignedObjectUrl = publicBucketUrl(key)
  const unsignedObjectRes = await fetch(unsignedObjectUrl, { method: 'HEAD' })
  console.log(
    `   (Bucket object visibility: ${unsignedObjectRes.status === 200 ? 'public-read' : `private (${unsignedObjectRes.status})`})`,
  )

  console.log('6. DELETE and verify removal')
  await storage.delete(key)
  assert.equal(await storage.stat(key), null)

  console.log('RustFS live smoke verification passed.')
} finally {
  await storage.delete(key).catch(() => undefined)
  storage.onModuleDestroy()
}
