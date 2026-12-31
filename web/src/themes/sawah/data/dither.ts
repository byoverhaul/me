/** A 4 by 4 Bayer matrix: the order in which the pixels of a tile fill up. */
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
]
const SIZE = BAYER.length

/**
 * A mask that thins out in ordered dots, the way 16-bit games drew a gradient.
 * One SVG tile, 4 pixels wide, that repeats across the page. It is nearly solid
 * on the `from` edge and nearly empty on the other.
 */
export function ditherMask(rows: number, from: 'top' | 'bottom') {
  let path = ''
  for (let y = 0; y < rows; y++) {
    const solid = from === 'top' ? rows - y : y + 1
    const density = solid / (rows + 1)
    for (let x = 0; x < SIZE; x++) {
      if ((BAYER[y % SIZE][x] + 0.5) / SIZE ** 2 < density) {
        path += `M${x} ${y}h1v1h-1z`
      }
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${SIZE}' height='${rows}' shape-rendering='crispEdges'><path d='${path}'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
