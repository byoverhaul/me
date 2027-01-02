/** Limits of an image's share of the text column. Mirrors the CMS. */
export const MIN_DISPLAY_WIDTH = 20
export const MAX_DISPLAY_WIDTH = 100

/** A valid share in percent, or null when the image keeps its own size. */
export function parseDisplayWidth(value: unknown): number | null {
  const width = typeof value === 'string' && value ? Number(value) : value
  return typeof width === 'number' &&
    Number.isInteger(width) &&
    width >= MIN_DISPLAY_WIDTH &&
    width <= MAX_DISPLAY_WIDTH
    ? width
    : null
}

/** The nearest allowed share for a width dragged in a column, both in pixels. */
export function displayWidthFromPixels(pixels: number, column: number): number {
  const share = column > 0 ? Math.round((pixels / column) * 100) : 100
  return Math.min(MAX_DISPLAY_WIDTH, Math.max(MIN_DISPLAY_WIDTH, share))
}

export function displayWidthLabel(width: number | null): string {
  return width === null ? 'Original size' : `${width}%`
}
