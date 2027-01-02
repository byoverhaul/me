import { readUploadedImage } from './editor-extensions'

/**
 * Reads image files from a paste or a drop. Empty when the editor should
 * handle the content itself: its own copied blocks, and rich text from apps
 * such as Word or Excel, which add a picture of the text to the clipboard.
 */
export function transferredImages(transfer: DataTransfer | null): File[] {
  const images = [...(transfer?.files ?? [])].filter((file) =>
    file.type.startsWith('image/'),
  )
  if (!transfer || images.length === 0) return []
  const html = transfer.getData('text/html')
  if (!html) return images
  const { body } = new DOMParser().parseFromString(html, 'text/html')
  if (body.querySelector('[data-pm-slice]')) return []
  body.querySelectorAll('style, script').forEach((element) => element.remove())
  return body.textContent?.trim() ? [] : images
}

/** Counts pasted images the editor leaves out because they are not uploaded. */
export function countSkippedImages(transfer: DataTransfer | null): number {
  const html = transfer?.getData('text/html')
  if (!html) return 0
  const { images } = new DOMParser().parseFromString(html, 'text/html')
  return [...images].filter((image) => !readUploadedImage(image)).length
}
