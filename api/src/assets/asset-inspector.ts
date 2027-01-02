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
  // First chunk must be a 13-byte IHDR (0x49484452).
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) {
    throw new InvalidAssetError('PNG header is malformed.')
  }
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

function inspectWebp(bytes: Uint8Array): { width: number; height: number } {
  if (
    bytes.byteLength < 25 ||
    ascii(bytes, 0, 4) !== 'RIFF' ||
    ascii(bytes, 8, 12) !== 'WEBP'
  ) {
    throw new InvalidAssetError('File bytes do not match a valid WebP image.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const riffSize = view.getUint32(4, true)
  if (riffSize < 12 || riffSize + 8 > bytes.byteLength) {
    throw new InvalidAssetError('WebP RIFF header length is malformed.')
  }
  const chunk = ascii(bytes, 12, 16)
  if (chunk === 'VP8X') {
    if (bytes.byteLength < 30 || view.getUint32(16, true) !== 10) {
      throw new InvalidAssetError('WebP VP8X header is malformed.')
    }
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16))
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16))
    return { width, height }
  }
  if (chunk === 'VP8 ') {
    if (
      bytes.byteLength < 30 ||
      (bytes[20] & 1) !== 0 ||
      bytes[23] !== 0x9d ||
      bytes[24] !== 0x01 ||
      bytes[25] !== 0x2a
    ) {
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
  let orientation = 1

  while (offset + 2 <= bytes.byteLength) {
    if (bytes[offset] !== 0xff) {
      throw new InvalidAssetError('JPEG marker stream is malformed.')
    }
    while (offset < bytes.byteLength && bytes[offset] === 0xff) offset += 1
    if (offset >= bytes.byteLength) break
    const marker = bytes[offset]
    offset += 1

    // Stop before image scan data (SOS) or at end of image (EOI).
    if (marker === 0xd9 || marker === 0xda) {
      break
    }
    // Standalone markers without length payload.
    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      continue
    }
    if (offset + 2 > bytes.byteLength) break
    const length = view.getUint16(offset)
    if (length < 2 || offset + length > bytes.byteLength) {
      throw new InvalidAssetError('JPEG segment length is invalid.')
    }
    if (marker === 0xe1 && orientation === 1) {
      const parsed = readExifOrientation(bytes, offset + 2, length - 2)
      if (parsed !== undefined) orientation = parsed
    }
    // Start Of Frame markers (baseline, extended, progressive, etc.) except DHT/DAC/JPG.
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    if (isSof) {
      if (length < 8) {
        throw new InvalidAssetError('JPEG frame header is truncated.')
      }
      const height = view.getUint16(offset + 3)
      const width = view.getUint16(offset + 5)
      return orientation >= 5 && orientation <= 8
        ? { width: height, height: width }
        : { width, height }
    }
    offset += length
  }
  throw new InvalidAssetError('JPEG image dimensions could not be found.')
}

function readExifOrientation(
  bytes: Uint8Array,
  start: number,
  length: number,
): number | undefined {
  if (length < 14 || ascii(bytes, start, start + 6) !== 'Exif\0\0') {
    return undefined
  }
  const tiff = start + 6
  const tiffLen = length - 6
  const endian = ascii(bytes, tiff, tiff + 2)
  if (endian !== 'II' && endian !== 'MM') return undefined
  const little = endian === 'II'
  const view = new DataView(bytes.buffer, bytes.byteOffset + tiff, tiffLen)
  if (view.getUint16(2, little) !== 42) return undefined
  const ifdOffset = view.getUint32(4, little)
  if (ifdOffset + 2 > tiffLen) return undefined
  const entries = view.getUint16(ifdOffset, little)
  for (let i = 0; i < entries; i += 1) {
    const entryOffset = ifdOffset + 2 + i * 12
    if (entryOffset + 12 > tiffLen) break
    if (view.getUint16(entryOffset, little) === 0x0112) {
      const value = view.getUint16(entryOffset + 8, little)
      return value >= 1 && value <= 8 ? value : undefined
    }
  }
  return undefined
}

const ALLOWED_SVG_ELEMENTS = new Set([
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'title',
  'desc',
  'metadata',
  'style',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
  'textpath',
  'marker',
  'pattern',
  'clippath',
  'mask',
  'lineargradient',
  'radialgradient',
  'stop',
  'filter',
  'feblend',
  'fecolormatrix',
  'fecomponenttransfer',
  'fecomposite',
  'feconvolvematrix',
  'fediffuselighting',
  'fedisplacementmap',
  'fedistantlight',
  'fedropshadow',
  'feflood',
  'fefunca',
  'fefuncb',
  'fefuncg',
  'fefuncr',
  'fegaussianblur',
  'femerge',
  'femergenode',
  'femorphology',
  'feoffset',
  'fepointlight',
  'fespecularlighting',
  'fespotlight',
  'fetile',
  'feturbulence',
  'switch',
  'view',
])

const URI_ATTRIBUTES = new Set([
  'href',
  'src',
  'action',
  'formaction',
  'poster',
  'data',
])

const FRAGMENT_REF_PATTERN = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/
const EVENT_HANDLER_ATTR = /^on[a-z]/i
const XML_NAME_CHAR = /[A-Za-z0-9_.:-]/
const NAMED_XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
}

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
  if (source.startsWith('\uFEFF')) {
    source = source.slice(1)
  }

  const rootAttrs = validateSvgDocument(source)
  const parsedWidth = parseSvgLength(rootAttrs.get('width'))
  const parsedHeight = parseSvgLength(rootAttrs.get('height'))
  if (parsedWidth && parsedHeight) {
    return {
      width: Math.round(parsedWidth),
      height: Math.round(parsedHeight),
    }
  }

  const viewBox = rootAttrs.get('viewbox')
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

/**
 * Single-pass XML/SVG tokenizer and allowlist validator. Decodes XML entities
 * and CSS escapes before checking URI/style safety, and only checks attribute
 * names (never text node content) for `on*` handlers.
 */
function validateSvgDocument(source: string): Map<string, string> {
  const length = source.length
  const stack: string[] = []
  let rootAttrs: Map<string, string> | undefined
  let rootClosed = false
  let inStyle = false
  let styleBuffer = ''
  let i = 0

  while (i < length) {
    const nextLt = source.indexOf('<', i)
    if (nextLt === -1) {
      const trailing = source.slice(i)
      if (!rootClosed || trailing.trim() !== '') {
        throw new InvalidAssetError('File must be a standalone <svg> document.')
      }
      break
    }

    if (nextLt > i) {
      const text = source.slice(i, nextLt)
      if (!rootAttrs || rootClosed) {
        if (text.trim() !== '') {
          throw new InvalidAssetError(
            'File must be a standalone <svg> document.',
          )
        }
      } else if (inStyle) {
        styleBuffer += decodeXmlEntities(text)
      }
      i = nextLt
    }

    // Comment: <!-- ... -->
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4)
      if (end === -1) {
        throw new InvalidAssetError('SVG contains an unclosed XML comment.')
      }
      i = end + 3
      continue
    }

    // CDATA: <![CDATA[ ... ]]>
    if (source.startsWith('<![CDATA[', i)) {
      if (!rootAttrs || rootClosed) {
        throw new InvalidAssetError('SVG contains misplaced CDATA content.')
      }
      const end = source.indexOf(']]>', i + 9)
      if (end === -1) {
        throw new InvalidAssetError('SVG contains an unclosed CDATA section.')
      }
      if (inStyle) {
        styleBuffer += source.slice(i + 9, end)
      }
      i = end + 3
      continue
    }

    // Reject DOCTYPE, ENTITY, and any other <!...> declaration
    if (source.startsWith('<!', i)) {
      throw new InvalidAssetError(
        'SVG files must not contain DOCTYPE or XML ENTITY declarations.',
      )
    }

    // Processing instructions: allow only <?xml ...?> prolog before <svg>
    if (source.startsWith('<?', i)) {
      const end = source.indexOf('?>', i + 2)
      if (end === -1) {
        throw new InvalidAssetError(
          'SVG contains an unclosed XML processing instruction.',
        )
      }
      const piBody = source.slice(i + 2, end)
      const piTarget = /^([A-Za-z_][A-Za-z0-9_.:-]*)(?:\s|$)/.exec(piBody)?.[1]
      if (rootAttrs || piTarget?.toLowerCase() !== 'xml') {
        throw new InvalidAssetError(
          'SVG contains a disallowed XML processing instruction.',
        )
      }
      i = end + 2
      continue
    }

    // Closing tag: </name>
    if (source.startsWith('</', i)) {
      const end = source.indexOf('>', i + 2)
      if (end === -1) {
        throw new InvalidAssetError('SVG contains an unclosed closing tag.')
      }
      const rawName = source.slice(i + 2, end).trim()
      const localName = xmlLocalName(rawName)
      const expected = stack.pop()
      if (!expected || expected !== localName) {
        throw new InvalidAssetError('SVG has mismatched closing tags.')
      }
      if (localName === 'style') {
        assertSafeCss(styleBuffer)
        styleBuffer = ''
        inStyle = false
      }
      if (stack.length === 0) {
        rootClosed = true
      }
      i = end + 1
      continue
    }

    // Opening or self-closing tag
    if (rootClosed) {
      throw new InvalidAssetError('File must be a standalone <svg> document.')
    }
    const parsed = parseOpenTag(source, i)
    if (!rootAttrs) {
      if (parsed.localName !== 'svg') {
        throw new InvalidAssetError('File must be a standalone <svg> document.')
      }
      rootAttrs = parsed.attrs
    }
    if (!ALLOWED_SVG_ELEMENTS.has(parsed.localName)) {
      throw new InvalidAssetError(
        `SVG contains disallowed element <${parsed.localName}>.`,
      )
    }
    validateSvgAttributes(parsed.attrs)

    if (!parsed.selfClosing) {
      stack.push(parsed.localName)
      if (parsed.localName === 'style') {
        inStyle = true
        styleBuffer = ''
      }
    } else if (stack.length === 0) {
      rootClosed = true
    }
    i = parsed.nextIndex
  }

  if (!rootAttrs || !rootClosed || stack.length !== 0) {
    throw new InvalidAssetError('File must be a standalone <svg> document.')
  }
  return rootAttrs
}

function parseOpenTag(
  source: string,
  start: number,
): {
  localName: string
  attrs: Map<string, string>
  selfClosing: boolean
  nextIndex: number
} {
  const length = source.length
  let i = start + 1
  const nameStart = i
  while (i < length && XML_NAME_CHAR.test(source[i])) i += 1
  if (i === nameStart) {
    throw new InvalidAssetError('SVG contains a malformed tag.')
  }
  const rawName = source.slice(nameStart, i)
  const localName = xmlLocalName(rawName)
  const attrs = new Map<string, string>()

  while (i < length) {
    while (i < length && /\s/.test(source[i])) i += 1
    if (i >= length) {
      throw new InvalidAssetError('SVG contains an unclosed opening tag.')
    }
    if (source[i] === '>') {
      return { localName, attrs, selfClosing: false, nextIndex: i + 1 }
    }
    if (source[i] === '/' && source[i + 1] === '>') {
      return { localName, attrs, selfClosing: true, nextIndex: i + 2 }
    }

    const attrStart = i
    while (i < length && XML_NAME_CHAR.test(source[i])) i += 1
    if (i === attrStart) {
      throw new InvalidAssetError('SVG contains a malformed attribute name.')
    }
    const rawAttrName = source.slice(attrStart, i).toLowerCase()
    const attrLocal = xmlLocalName(rawAttrName)

    while (i < length && /\s/.test(source[i])) i += 1
    if (source[i] !== '=') {
      throw new InvalidAssetError('SVG attributes must use quoted values.')
    }
    i += 1
    while (i < length && /\s/.test(source[i])) i += 1
    const quote = source[i]
    if (quote !== '"' && quote !== "'") {
      throw new InvalidAssetError('SVG attributes must use quoted values.')
    }
    i += 1
    const valStart = i
    const valEnd = source.indexOf(quote, valStart)
    if (valEnd === -1) {
      throw new InvalidAssetError('SVG contains an unclosed attribute value.')
    }
    const decoded = decodeXmlEntities(source.slice(valStart, valEnd))
    if (rawAttrName === 'xml:base') {
      throw new InvalidAssetError('SVG must not set xml:base.')
    }
    if (EVENT_HANDLER_ATTR.test(attrLocal)) {
      throw new InvalidAssetError(
        'SVG must not contain inline event handler attributes.',
      )
    }
    attrs.set(attrLocal, decoded)
    i = valEnd + 1
  }

  throw new InvalidAssetError('SVG contains an unclosed opening tag.')
}

function validateSvgAttributes(attrs: Map<string, string>): void {
  for (const [name, value] of attrs) {
    if (URI_ATTRIBUTES.has(name)) {
      const normalized = value.replace(/[\u0000-\u0020]+/g, '')
      if (!FRAGMENT_REF_PATTERN.test(normalized)) {
        throw new InvalidAssetError(
          'SVG URI attributes may only reference internal #fragment IDs.',
        )
      }
      continue
    }
    if (name === 'style') {
      assertSafeCss(value)
      continue
    }
    // Presentation attributes (fill, stroke, filter, clip-path, mask, marker-*)
    // may reference internal definitions via url(#id), never external/data URIs.
    if (/url\s*\(/i.test(value)) {
      assertSafeCssUrls(value)
    }
  }
}

function decodeXmlEntities(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9._-]*);/g, (_m, ref: string) => {
    if (ref.startsWith('#x') || ref.startsWith('#X')) {
      const code = Number.parseInt(ref.slice(2), 16)
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
        throw new InvalidAssetError('SVG contains an invalid character reference.')
      }
      return String.fromCodePoint(code)
    }
    if (ref.startsWith('#')) {
      const code = Number.parseInt(ref.slice(1), 10)
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
        throw new InvalidAssetError('SVG contains an invalid character reference.')
      }
      return String.fromCodePoint(code)
    }
    const resolved = NAMED_XML_ENTITIES[ref]
    if (resolved === undefined) {
      throw new InvalidAssetError('SVG contains an unsupported XML entity.')
    }
    return resolved
  })
}

function decodeCssEscapes(css: string): string {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return withoutComments.replace(
    /\\([0-9a-fA-F]{1,6})\s?|\\([^\r\n\f0-9a-fA-F])/g,
    (_m, hex: string | undefined, literal: string | undefined) => {
      if (literal !== undefined) return literal
      const code = Number.parseInt(hex!, 16)
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return ''
      return String.fromCodePoint(code)
    },
  )
}

function assertSafeCss(css: string): void {
  const decoded = decodeCssEscapes(css)
  if (/@import\b/i.test(decoded)) {
    throw new InvalidAssetError(
      'SVG must be self-contained with no external @import rules.',
    )
  }
  if (/(?:expression\s*\(|behavior\s*:|-moz-binding\s*:)/i.test(decoded)) {
    throw new InvalidAssetError('SVG contains disallowed CSS expressions.')
  }
  assertSafeCssUrls(decoded)
}

function assertSafeCssUrls(text: string): void {
  const urlPattern = /url\s*\(([^)]*)\)/gi
  let match: RegExpExecArray | null
  while ((match = urlPattern.exec(text)) !== null) {
    const inner = match[1].trim().replace(/^['"]|['"]$/g, '').trim()
    if (!FRAGMENT_REF_PATTERN.test(inner)) {
      throw new InvalidAssetError(
        'SVG CSS url() values may only reference internal #fragment IDs.',
      )
    }
  }
  // Reject unclosed url( tokens that could hide an external URL from the regex above.
  const stripped = text.replace(urlPattern, '')
  if (/url\s*\(/i.test(stripped)) {
    throw new InvalidAssetError('SVG contains a malformed CSS url() value.')
  }
}

function xmlLocalName(raw: string): string {
  const colon = raw.lastIndexOf(':')
  return (colon === -1 ? raw : raw.slice(colon + 1)).toLowerCase()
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
