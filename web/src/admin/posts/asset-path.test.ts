import { describe, expect, test } from 'bun:test'
import {
  collectDocumentAssetIds,
  uploadedAssetId,
  uploadedAssetPath,
} from './asset-path'

const origin = 'https://example.com'
const id = '0190a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a5b'
const path = `/api/assets/${id}/content`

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

describe('uploadedAssetId and collectDocumentAssetIds', () => {
  test('extracts the asset UUID from paths and same-origin URLs', () => {
    expect(uploadedAssetId(path)).toBe(id)
    expect(uploadedAssetId(origin + path, origin)).toBe(id)
    expect(uploadedAssetId('https://other.example' + path, origin)).toBeNull()
    expect(uploadedAssetId('/blog/post')).toBeNull()
  })

  test('walks nested Tiptap JSON and collects unique inline asset IDs', () => {
    const secondId = '0190a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a5c'
    const doc = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: path } },
        {
          type: 'blockquote',
          content: [
            { type: 'image', attrs: { src: `/api/assets/${secondId}/content` } },
            { type: 'image', attrs: { src: path } },
            { type: 'image', attrs: { src: 'https://example.com/other.png' } },
          ],
        },
      ],
    }
    expect([...collectDocumentAssetIds(doc)]).toEqual([id, secondId])
  })
})
