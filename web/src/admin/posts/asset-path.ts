const ASSET_PATH =
  /^\/api\/assets\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/content$/

/**
 * The stored path of an uploaded asset, or null for any other image address.
 * The CMS rejects posts with other images. Browsers copy a page's images with
 * full addresses, so those of this site become paths again.
 */
export function uploadedAssetPath(src: string, origin: string): string | null {
  const path = src.startsWith(`${origin}/`) ? src.slice(origin.length) : src
  return ASSET_PATH.test(path) ? path : null
}
