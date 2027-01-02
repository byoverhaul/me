export const ASSET_MIME_TYPES = [
  'image/svg+xml',
  'image/webp',
  'image/png',
  'image/jpeg',
] as const

export type AssetMimeType = (typeof ASSET_MIME_TYPES)[number]

export const OG_ASSET_MIME_TYPES = ['image/png', 'image/jpeg'] as const

const MIME_EXTENSIONS: Record<AssetMimeType, string> = {
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
}

export const ASSET_MAX_BYTES: Record<AssetMimeType, number> = {
  'image/svg+xml': 512 * 1024,
  'image/webp': 5 * 1024 * 1024,
  'image/png': 5 * 1024 * 1024,
  'image/jpeg': 5 * 1024 * 1024,
}

export const ASSET_MAX_DIMENSION = 4096

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ASSET_PATH_PATTERN =
  /^\/api\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/content$/

export class InvalidAssetError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidAssetError'
  }
}

export interface InspectedAsset {
  mimeType: AssetMimeType
  width: number
  height: number
  byteSize: number
}

export function isAssetMimeType(value: string): value is AssetMimeType {
  return ASSET_MIME_TYPES.includes(value as AssetMimeType)
}

export function isAssetId(value: string): boolean {
  return UUID_PATTERN.test(value)
}

/**
 * Matches the shared RustFS gateway's `assets/` read allowlist:
 * `GET|HEAD /<bucket>/assets/<prefix>/blog/<uuid>.<ext>?...X-Amz-Signature=...`
 */
export function blogAssetObjectKey(
  prefix: string,
  id: string,
  mimeType: AssetMimeType,
): string {
  const segment = prefix ? `${prefix}/` : ''
  return `assets/${segment}blog/${id}.${MIME_EXTENSIONS[mimeType]}`
}

export function assetContentPath(id: string): string {
  return `/api/assets/${id}/content`
}

export function parseAssetContentPath(path: string): string | null {
  return ASSET_PATH_PATTERN.exec(path)?.[1] ?? null
}

/**
 * Verifies raw upload bytes against the declared MIME type, extracts intrinsic
 * dimensions, and enforces strict XSS/external-resource hygiene for SVGs.
 */
export function inspectAsset(
  bytes: Uint8Array,
  declaredMimeType: AssetMimeType,
): InspectedAsset {
  if (bytes.byteLength === 0) {
    throw new InvalidAssetError('Uploaded asset is empty.')
  }
  if (bytes.byteLength > ASSET_MAX_BYTES[declaredMimeType]) {
    throw new InvalidAssetError(
      `Asset exceeds the ${Math.round(ASSET_MAX_BYTES[declaredMimeType] / 1024)} KiB limit for ${declaredMimeType}.`,
    )
  }

  let dimensions: { width: number; height: number }
  switch (declaredMimeType) {
    case 'image/png':
      dimensions = inspectPng(bytes)
      break
    case 'image/webp':
      dimensions = inspectWebp(bytes)
      break
    case 'image/jpeg':
      dimensions = inspectJpeg(bytes)
      break
    case 'image/svg+xml':
      dimensions = inspectSvg(bytes)
      break
  }

  assertDimensions(dimensions.width, dimensions.height)
  return {
    mimeType: declaredMimeType,
    width: dimensions.width,
    height: dimensions.height,
    byteSize: bytes.byteLength,
  }
}

function assertDimensions(width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new InvalidAssetError('Could not read valid image dimensions.')
  }
  if (width > ASSET_MAX_DIMENSION || height > ASSET_MAX_DIMENSION) {
    throw new InvalidAssetError(
      `Image dimensions must be ${ASSET_MAX_DIMENSION}px or smaller.`,
    )
  }
}

function inspectPng(bytes: Uint8Array): { width: number; height: number } {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.byteLength < 24 || !sig.every((b, i) => bytes[i] === b)) {
    throw new InvalidAssetError('File bytes do not match a valid PNG image.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // First chunk must be IHDR (0x49484452).
  if (view.getUint32(12) !== 0x49484452) {
    throw new InvalidAssetError('PNG header is malformed.')
  }
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

function inspectWebp(bytes: Uint8Array): { width: number; height: number } {
  if (
    bytes.byteLength < 30 ||
    ascii(bytes, 0, 4) !== 'RIFF' ||
    ascii(bytes, 8, 12) !== 'WEBP'
  ) {
    throw new InvalidAssetError('File bytes do not match a valid WebP image.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunk = ascii(bytes, 12, 16)
  if (chunk === 'VP8X') {
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16))
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16))
    return { width, height }
  }
  if (chunk === 'VP8 ') {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
      throw new InvalidAssetError('WebP VP8 bitstream header is malformed.')
    }
    const width = view.getUint16(26, true) & 0x3fff
    const height = view.getUint16(28, true) & 0x3fff
    return { width, height }
  }
  if (chunk === 'VP8L') {
    if (bytes[20] !== 0x2f) {
      throw new InvalidAssetError('WebP VP8L bitstream header is malformed.')
    }
    const bits = view.getUint32(21, true)
    const width = (bits & 0x3fff) + 1
    const height = ((bits >> 14) & 0x3fff) + 1
    return { width, height }
  }
  throw new InvalidAssetError('Unsupported WebP chunk format.')
}

function inspectJpeg(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new InvalidAssetError('File bytes do not match a valid JPEG image.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 2
  while (offset + 4 <= bytes.byteLength) {
    if (bytes[offset] !== 0xff) {
      throw new InvalidAssetError('JPEG marker stream is malformed.')
    }
    while (offset < bytes.byteLength && bytes[offset] === 0xff) offset += 1
    if (offset >= bytes.byteLength) break
    const marker = bytes[offset]
    offset += 1
    // Standalone markers without length payload.
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue
    }
    if (offset + 2 > bytes.byteLength) break
    const length = view.getUint16(offset)
    if (length < 2 || offset + length > bytes.byteLength) {
      throw new InvalidAssetError('JPEG segment length is invalid.')
    }
    // Start Of Frame markers (baseline, extended, progressive, etc.) except DHT/DAC/JPG.
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    if (isSof) {
      if (length < 7) {
        throw new InvalidAssetError('JPEG frame header is truncated.')
      }
      const height = view.getUint16(offset + 3)
      const width = view.getUint16(offset + 5)
      return { width, height }
    }
    offset += length
  }
  throw new InvalidAssetError('JPEG image dimensions could not be found.')
}

const FORBIDDEN_SVG_DECL = /<!(?:DOCTYPE|ENTITY)\b/i
const FORBIDDEN_SVG_TAGS =
  /<\s*(?:[a-z0-9_-]+:)?(?:script|foreignobject|iframe|object|embed|applet|base|meta|link|animate|animatemotion|animatetransform|set|handler|listener)\b/i
const SVG_EVENT_HANDLER = /\bon[a-z]+\s*=/i
const DANGEROUS_URI_SCHEME =
  /(?:javascript|vbscript)\s*:|data\s*:\s*(?:text\/html|application\/)/i
const EXTERNAL_REF_ATTR =
  /\b(?:(?:xlink:)?href|src|action)\s*=\s*(?:"\s*(?:https?:|\/\/)|'\s*(?:https?:|\/\/))/i
const EXTERNAL_CSS_URL =
  /url\(\s*['"]?\s*(?:https?:|\/\/)|@import\b/i
const ROOT_SVG_OPEN =
  /^(?:\uFEFF)?(?:\s|<!--[\s\S]*?-->|<\?xml[\s\S]*?\?>)*<svg\b([^>]*)>/i

function inspectSvg(bytes: Uint8Array): { width: number; height: number } {
  for (const byte of bytes) {
    if (byte === 0) {
      throw new InvalidAssetError('SVG file contains invalid binary NUL bytes.')
    }
  }
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new InvalidAssetError('SVG file must be valid UTF-8 text.')
  }

  const rootMatch = ROOT_SVG_OPEN.exec(source)
  if (!rootMatch || !/<\/svg\s*>\s*$/i.test(source)) {
    throw new InvalidAssetError(
      'File must be a standalone <svg> document.',
    )
  }
  if (FORBIDDEN_SVG_DECL.test(source)) {
    throw new InvalidAssetError(
      'SVG files must not contain DOCTYPE or XML ENTITY declarations.',
    )
  }
  if (FORBIDDEN_SVG_TAGS.test(source)) {
    throw new InvalidAssetError(
      'SVG contains disallowed elements (scripts, foreignObject, embeds, or SMIL animations).',
    )
  }
  if (SVG_EVENT_HANDLER.test(source)) {
    throw new InvalidAssetError(
      'SVG must not contain inline event handler attributes.',
    )
  }
  if (DANGEROUS_URI_SCHEME.test(source)) {
    throw new InvalidAssetError(
      'SVG contains a disallowed URI scheme.',
    )
  }
  if (EXTERNAL_REF_ATTR.test(source) || EXTERNAL_CSS_URL.test(source)) {
    throw new InvalidAssetError(
      'SVG must be self-contained with no external http(s) references or @import rules.',
    )
  }

  const rootAttrs = rootMatch[1]
  const viewBox = readAttr(rootAttrs, 'viewBox')
  const rawWidth = readAttr(rootAttrs, 'width')
  const rawHeight = readAttr(rootAttrs, 'height')

  const parsedWidth = parseSvgLength(rawWidth)
  const parsedHeight = parseSvgLength(rawHeight)
  if (parsedWidth && parsedHeight) {
    return {
      width: Math.round(parsedWidth),
      height: Math.round(parsedHeight),
    }
  }

  if (viewBox) {
    const parts = viewBox
      .trim()
      .split(/[\s,]+/)
      .map(Number)
    if (
      parts.length === 4 &&
      parts.every(Number.isFinite) &&
      parts[2] > 0 &&
      parts[3] > 0
    ) {
      return {
        width: Math.round(parts[2]),
        height: Math.round(parts[3]),
      }
    }
  }

  throw new InvalidAssetError(
    'SVG must specify numeric width/height attributes or a valid viewBox.',
  )
}

function readAttr(attrs: string, name: string): string | undefined {
  const match = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    'i',
  ).exec(attrs)
  return match?.[1] ?? match?.[2]
}

function parseSvgLength(value: string | undefined): number | undefined {
  if (!value) return undefined
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(value)
  if (!match) return undefined
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let out = ''
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i])
  return out
}
