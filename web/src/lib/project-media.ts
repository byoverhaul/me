import { createSitePublishing } from './site-publishing'

const defaultPublishing = createSitePublishing()

/**
 * Resolves the WebP copy beside a project's PNG screenshot (~85–91% smaller
 * than the PNG original) while honoring the active publishing profile base path.
 */
export function projectScreenshotUrl(
  previewImage: string,
  publishing = defaultPublishing,
) {
  return publishing.publicPath(previewImage.replace(/\.png$/, '.webp'))
}
