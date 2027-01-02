require('reflect-metadata')

const assert = require('node:assert/strict')
const http = require('node:http')
const { test } = require('node:test')
const {
  readAssetStorageConfig,
} = require('../dist/assets/asset-storage.config')
const {
  ObjectStorageUnavailableError,
} = require('../dist/assets/object-storage')
const { S3ObjectStorage } = require('../dist/assets/s3-object-storage')
const {
  blogAssetObjectKey,
  inspectAsset,
  InvalidAssetError,
  parseAssetContentPath,
} = require('../dist/assets/asset-inspector')

const BASE_ENV = {
  CMS_ORIGIN: 'https://byoverhaul.com',
  STORAGE_ENDPOINT: 'http://127.0.0.1:9000',
  STORAGE_PUBLIC_ENDPOINT: 'https://media.byoverhaul.com',
  STORAGE_ACCESS_KEY_ID: 'me-prod-api',
  STORAGE_SECRET_ACCESS_KEY: 'super-secret-value',
  STORAGE_BUCKET: 'me-prod',
  STORAGE_PREFIX: 'production',
}

test('disables storage cleanly when no STORAGE_* variables are set', () => {
  const config = readAssetStorageConfig({ CMS_ORIGIN: 'https://byoverhaul.com' })
  assert.equal(config.enabled, false)
  assert.equal(config.region, 'us-east-1')
})

test('reads a complete storage configuration and defaults region, path-style, prefix, and public endpoint', () => {
  const config = readAssetStorageConfig({
    CMS_ORIGIN: 'https://byoverhaul.com',
    STORAGE_ENDPOINT: 'https://storage.byoverhaul.com',
    STORAGE_FORCE_PATH_STYLE: 'true',
    STORAGE_ACCESS_KEY_ID: 'me-prod-api',
    STORAGE_SECRET_ACCESS_KEY: 'secret',
    STORAGE_BUCKET: 'me-prod',
  })
  assert.equal(config.enabled, true)
  assert.equal(config.publicEndpoint, 'https://storage.byoverhaul.com')
  assert.equal(config.region, 'us-east-1')
  assert.equal(config.forcePathStyle, true)
  assert.equal(config.objectPrefix, '')
  assert.equal(
    blogAssetObjectKey(
      config.objectPrefix,
      '01950000-0000-7000-8000-000000000001',
      'image/svg+xml',
    ),
    'assets/blog/01950000-0000-7000-8000-000000000001.svg',
  )
})

test('rejects partial or invalid storage configurations', () => {
  assert.throws(
    () => readAssetStorageConfig({ STORAGE_PREFIX: 'local' }),
    /STORAGE_ENDPOINT/,
  )
  assert.throws(
    () =>
      readAssetStorageConfig({
        ...BASE_ENV,
        STORAGE_PUBLIC_ENDPOINT: 'http://media.byoverhaul.com',
      }),
    /STORAGE_PUBLIC_ENDPOINT must use HTTPS/,
  )
  assert.throws(
    () =>
      readAssetStorageConfig({
        ...BASE_ENV,
        STORAGE_ENDPOINT: 'http://storage.byoverhaul.com',
      }),
    /STORAGE_ENDPOINT must use HTTPS/,
  )
  assert.throws(
    () =>
      readAssetStorageConfig({
        ...BASE_ENV,
        STORAGE_ENDPOINT: 'http://203.0.113.10:9000',
      }),
    /STORAGE_ENDPOINT must use HTTPS/,
  )
  for (const internalEndpoint of [
    'http://127.0.0.1:9000',
    'http://localhost:9000',
    'http://[::1]:9000',
    'http://rustfs:9000',
    'http://host.docker.internal:9000',
    'http://storage.local:9000',
    'http://10.0.0.5:9000',
    'http://172.16.0.5:9000',
    'http://192.168.1.5:9000',
    'https://storage.byoverhaul.com',
  ]) {
    const config = readAssetStorageConfig({
      ...BASE_ENV,
      STORAGE_ENDPOINT: internalEndpoint,
    })
    assert.equal(config.endpoint, internalEndpoint)
  }
  assert.throws(
    () =>
      readAssetStorageConfig({
        ...BASE_ENV,
        STORAGE_ENDPOINT: 'http://127.0.0.1:9000/extra-path',
      }),
    /origin without a path/,
  )
  assert.throws(
    () => readAssetStorageConfig({ ...BASE_ENV, STORAGE_BUCKET: 'Bad_Bucket' }),
    /STORAGE_BUCKET/,
  )
  assert.throws(
    () => readAssetStorageConfig({ ...BASE_ENV, STORAGE_PREFIX: 'bad/prefix' }),
    /STORAGE_PREFIX/,
  )
  assert.throws(
    () =>
      readAssetStorageConfig({
        ...BASE_ENV,
        STORAGE_FORCE_PATH_STYLE: 'yes',
      }),
    /STORAGE_FORCE_PATH_STYLE/,
  )
  assert.throws(
    () =>
      readAssetStorageConfig({
        ...BASE_ENV,
        STORAGE_SECRET_ACCESS_KEY: 'has space',
      }),
    /whitespace/,
  )
})

test('S3ObjectStorage signs path-style GET and HEAD URLs against publicEndpoint', async (t) => {
  const config = readAssetStorageConfig(BASE_ENV)
  const storage = new S3ObjectStorage(config)
  t.after(() => storage.onModuleDestroy())

  const key = blogAssetObjectKey(
    config.objectPrefix,
    '01950000-0000-7000-8000-000000000001',
    'image/svg+xml',
  )
  assert.equal(
    key,
    'assets/production/blog/01950000-0000-7000-8000-000000000001.svg',
  )

  const getUrl = new URL(await storage.presignGet(key, 3600))
  assert.equal(getUrl.origin, 'https://media.byoverhaul.com')
  assert.equal(getUrl.pathname, `/${config.bucket}/${key}`)
  assert.match(getUrl.searchParams.get('X-Amz-Signature') ?? '', /^[0-9a-f]{64}$/)
  assert.equal(getUrl.searchParams.get('X-Amz-Expires'), '3600')

  const headUrl = new URL(await storage.presignHead(key, 300))
  assert.equal(headUrl.origin, 'https://media.byoverhaul.com')
  assert.equal(headUrl.pathname, `/${config.bucket}/${key}`)
  assert.match(
    headUrl.searchParams.get('X-Amz-Signature') ?? '',
    /^[0-9a-f]{64}$/,
  )
})

test('S3ObjectStorage maps 5xx/429 and timeouts to ObjectStorageUnavailableError, but preserves 403', async (t) => {
  let mode = '502'
  const server = http.createServer((_req, res) => {
    if (mode === 'stall') return
    const status = Number(mode)
    res.writeHead(status, { 'Content-Type': 'application/xml' })
    res.end(`<Error><Code>Err${status}</Code></Error>`)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const { port } = server.address()
  const origin = `http://127.0.0.1:${port}`

  // Same endpoint & publicEndpoint verifies shared client/signer lifecycle too.
  const config = readAssetStorageConfig({
    STORAGE_ENDPOINT: origin,
    STORAGE_ACCESS_KEY_ID: 'key',
    STORAGE_SECRET_ACCESS_KEY: 'secret',
    STORAGE_BUCKET: 'me-dev',
  })
  const storage = new S3ObjectStorage(config, { connection: 300, response: 250 })
  t.after(() => storage.onModuleDestroy())

  const samplePut = {
    key: 'assets/blog/test.png',
    bytes: new Uint8Array([1, 2, 3]),
    mimeType: 'image/png',
    cacheControl: 'public, max-age=31536000, immutable',
  }

  for (const status of ['502', '503', '429', 'stall']) {
    mode = status
    await assert.rejects(
      () => storage.put(samplePut),
      ObjectStorageUnavailableError,
      `Expected mode ${status} to map to ObjectStorageUnavailableError`,
    )
  }

  mode = '403'
  await assert.rejects(
    () => storage.put(samplePut),
    (error) => !(error instanceof ObjectStorageUnavailableError),
  )

  const signed = new URL(await storage.presignGet(samplePut.key, 60))
  assert.equal(signed.origin, origin)
})

test('parses valid asset content paths and rejects malformed ones', () => {
  const id = '01950000-0000-7000-8000-000000000001'
  assert.equal(parseAssetContentPath(`/api/assets/${id}/content`), id)
  assert.equal(parseAssetContentPath('/api/assets/not-a-uuid/content'), null)
  assert.equal(parseAssetContentPath('https://evil.test/img.png'), null)
})

test('inspects valid PNG, WebP (VP8X/VP8L), JPEG, and Fieldbook SVG files', () => {
  // Minimal PNG header (1200x630)
  const png = new Uint8Array(24)
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const pngView = new DataView(png.buffer)
  pngView.setUint32(16, 1200)
  pngView.setUint32(20, 630)
  assert.deepEqual(inspectAsset(png, 'image/png'), {
    mimeType: 'image/png',
    width: 1200,
    height: 630,
    byteSize: 24,
  })

  // Minimal WebP VP8X header (1472x736) with valid 10-byte VP8X chunk size
  const webp = new Uint8Array(30)
  webp.set(Buffer.from('RIFF\x16\x00\x00\x00WEBPVP8X\x0a\x00\x00\x00', 'binary'))
  const w = 1472 - 1
  const h = 736 - 1
  webp[24] = w & 0xff
  webp[25] = (w >> 8) & 0xff
  webp[26] = (w >> 16) & 0xff
  webp[27] = h & 0xff
  webp[28] = (h >> 8) & 0xff
  webp[29] = (h >> 16) & 0xff
  assert.deepEqual(inspectAsset(webp, 'image/webp'), {
    mimeType: 'image/webp',
    width: 1472,
    height: 736,
    byteSize: 30,
  })

  // Minimal 25-byte WebP VP8L lossless header (32x16)
  const vp8l = new Uint8Array(25)
  vp8l.set(Buffer.from('RIFF\x11\x00\x00\x00WEBPVP8L\x05\x00\x00\x00', 'binary'))
  vp8l[20] = 0x2f
  const vp8lBits = (32 - 1) | ((16 - 1) << 14)
  new DataView(vp8l.buffer).setUint32(21, vp8lBits, true)
  assert.deepEqual(inspectAsset(vp8l, 'image/webp'), {
    mimeType: 'image/webp',
    width: 32,
    height: 16,
    byteSize: 25,
  })

  // Minimal JPEG with SOF0 (800x600)
  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x02, 0x58, 0x03, 0x20, 0x01,
    0x00, 0xff, 0xd9,
  ])
  assert.deepEqual(inspectAsset(jpeg, 'image/jpeg'), {
    mimeType: 'image/jpeg',
    width: 800,
    height: 600,
    byteSize: jpeg.byteLength,
  })

  // Rotated JPEG (EXIF Orientation = 6, 90 deg CW): swaps 800x600 -> 600x800
  const exifPayload = new Uint8Array([
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // Exif\0\0
    0x49, 0x49, 0x2a, 0x00, // II, 42
    0x08, 0x00, 0x00, 0x00, // IFD0 offset = 8
    0x01, 0x00, // 1 entry
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, // Orientation = 6
  ])
  const app1Len = exifPayload.byteLength + 2
  const rotatedJpeg = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff, ...exifPayload,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x02, 0x58, 0x03, 0x20, 0x01, 0x00,
    0xff, 0xd9,
  ])
  assert.deepEqual(inspectAsset(rotatedJpeg, 'image/jpeg'), {
    mimeType: 'image/jpeg',
    width: 600,
    height: 800,
    byteSize: rotatedJpeg.byteLength,
  })

  // Fieldbook animated SVG with CSS @keyframes, internal #dots pattern, trailing comment, and benign text
  const svg = Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?>
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 736 414" width="736" height="414" data-note="a > b">
      <defs><pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.9"/></pattern></defs>
      <style>@media (prefers-reduced-motion: no-preference) { .flow { animation: fb 2.8s linear infinite; } } @keyframes fb { to { stroke-dashoffset: -20; } }</style>
      <rect width="736" height="414" fill="#FAF7F2"/>
      <rect width="700" height="350" fill="url(#dots)"/>
      <text x="10" y="20">once = true &amp; online = ok</text>
    </svg><!-- exported -->`,
  )
  assert.deepEqual(inspectAsset(svg, 'image/svg+xml'), {
    mimeType: 'image/svg+xml',
    width: 736,
    height: 414,
    byteSize: svg.byteLength,
  })
})

test('rejects spoofed files and unsafe SVG payloads', () => {
  const pngAsJpeg = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  assert.throws(() => inspectAsset(pngAsJpeg, 'image/jpeg'), InvalidAssetError)
  assert.throws(() => inspectAsset(new Uint8Array(), 'image/png'), InvalidAssetError)

  const unsafeSvgs = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)"></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><foreignObject><div>hi</div></foreignObject></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><a href="javascript:alert(1)"></a></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><use href="&#106;avascript:alert(1)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><use href="&#104;ttps://evil.test/x.svg#a"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><use href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="https://evil.test/x.png"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>@import url("https://fonts.googleapis.com/css");</style></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>@\\69mport \\75rl("https://evil.test/x.css");</style></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10" style="fill: \\75rl(https://evil.test/x)"/></svg>',
    '<?xml-stylesheet type="text/xsl" href="data:text/xml;base64,PHg+PC94Pg=="?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
    '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg viewBox="0 0 10 10"></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" xml:base="https://evil.test/"></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg><svg viewBox="0 0 10 10"/>',
    '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>',
  ]
  for (const payload of unsafeSvgs) {
    assert.throws(
      () => inspectAsset(Buffer.from(payload), 'image/svg+xml'),
      InvalidAssetError,
      `Expected SVG to be rejected: ${payload}`,
    )
  }
})
