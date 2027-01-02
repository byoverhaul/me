const ASSET_PATH =
  /^\/api\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/content$/

/**
 * The stored path of an uploaded asset, or null for any other image address.
 * The CMS rejects posts with other images. Browsers copy a page's images with
 * full addresses, so those of this site become paths again.
 */
export function uploadedAssetPath(src: string, origin: string): string | null {
  const path = src.startsWith(`${origin}/`) ? src.slice(origin.length) : src
  return ASSET_PATH.test(path) ? path : null
}

/** Extracts the asset UUID from an uploaded asset path or same-origin URL. */
export function uploadedAssetId(src: string, origin = ''): string | null {
  const path =
    origin && src.startsWith(`${origin}/`) ? src.slice(origin.length) : src
  return ASSET_PATH.exec(path)?.[1] ?? null
}

/** Collects every uploaded inline asset ID referenced in a Tiptap document. */
export function collectDocumentAssetIds(
  node: unknown,
  out = new Set<string>(),
): Set<string> {
  if (!node || typeof node !== 'object') return out
  const record = node as {
    type?: unknown
    attrs?: { src?: unknown }
    content?: unknown
  }
  if (record.type === 'image' && typeof record.attrs?.src === 'string') {
    const id = uploadedAssetId(record.attrs.src)
    if (id) out.add(id)
  }
  if (Array.isArray(record.content)) {
    for (const child of record.content) {
      collectDocumentAssetIds(child, out)
    }
  }
  return out
}
