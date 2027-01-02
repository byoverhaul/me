import { describe, expect, test } from 'bun:test'
import { uploadedAssetPath } from './asset-path'

const origin = 'https://example.com'
const path = '/api/assets/0190a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a5b/content'

describe('uploadedAssetPath', () => {
  test('keeps an uploaded asset path', () => {
    expect(uploadedAssetPath(path, origin)).toBe(path)
  })

  test('shortens an address on this site', () => {
    expect(uploadedAssetPath(origin + path, origin)).toBe(path)
  })

  test.each([
    `https://other.example${path}`,
    `//example.com${path}`,
    `${path}?v=1`,
    'https://example.com/photo.png',
    'data:image/png;base64,AA',
    'blob:https://example.com/0190a1b2',
    '',
  ])('rejects %p', (src) => {
    expect(uploadedAssetPath(src, origin)).toBeNull()
  })
})
