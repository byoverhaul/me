import { projectScreenshotUrl } from '@/lib/project-media'

/** The WebP copy beside a project's PNG screenshot, at a tenth of the size. */
export function screenshotUrl(previewImage: string) {
  return projectScreenshotUrl(previewImage)
}
