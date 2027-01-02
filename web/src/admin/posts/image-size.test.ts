import { describe, expect, test } from 'bun:test'
import { displayWidthFromPixels, parseDisplayWidth } from './image-size'

describe('parseDisplayWidth', () => {
  test.each([
    [60, 60],
    ['60', 60],
    [20, 20],
    [100, 100],
  ])('accepts %p', (value, width) => {
    expect(parseDisplayWidth(value)).toBe(width)
  })

  test.each([null, undefined, '', 'wide', '60%', 19, 101, 50.5])(
    'treats %p as the original size',
    (value) => {
      expect(parseDisplayWidth(value)).toBeNull()
    },
  )
})

describe('displayWidthFromPixels', () => {
  test.each([
    [368, 736, 50],
    [10, 736, 20],
    [-50, 736, 20],
    [900, 736, 100],
    [100, 0, 100],
  ])('%p of %p is %p%%', (pixels, column, width) => {
    expect(displayWidthFromPixels(pixels, column)).toBe(width)
  })
})
