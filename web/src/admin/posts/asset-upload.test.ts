import { describe, expect, test } from 'bun:test'
import {
  defaultStorageStatus,
  OG_IMAGE_MIME_TYPES,
  resolveUploadMimeType,
  storageUnavailableMessage,
  validateUploadFile,
} from './asset-validation'

function fakeFile(name: string, type: string, size: number) {
  return new File([new Uint8Array(size)], name, { type })
}

describe('asset upload helpers', () => {
  test('resolves MIME types from file.type or falls back to extension', () => {
    expect(resolveUploadMimeType(fakeFile('fig.svg', 'image/svg+xml', 10))).toBe(
      'image/svg+xml',
    )
    expect(resolveUploadMimeType(fakeFile('cover.WEBP', '', 10))).toBe(
      'image/webp',
    )
    expect(resolveUploadMimeType(fakeFile('photo.jpg', '', 10))).toBe(
      'image/jpeg',
    )
    expect(resolveUploadMimeType(fakeFile('notes.txt', 'text/plain', 10))).toBe(
      null,
    )
  })

  test('enforces server-reported maxBytes and allowed MIME types', () => {
    const file = fakeFile('diagram.svg', 'image/svg+xml', 2048)
    expect(
      validateUploadFile(file, { maxBytesByType: { 'image/svg+xml': 4096 } }),
    ).toBe('image/svg+xml')
    expect(() =>
      validateUploadFile(file, { maxBytesByType: { 'image/svg+xml': 1024 } }),
    ).toThrow(/1 KiB/)
    expect(() =>
      validateUploadFile(file, { allowedMimeTypes: OG_IMAGE_MIME_TYPES }),
    ).toThrow(/PNG, JPEG/)
    expect(() =>
      validateUploadFile(fakeFile('empty.png', 'image/png', 0)),
    ).toThrow(/empty/)
  })

  test('distinguishes transient storage status errors from unconfigured storage', () => {
    expect(storageUnavailableMessage(defaultStorageStatus(false))).toContain(
      'Configure RustFS',
    )
    expect(storageUnavailableMessage(defaultStorageStatus(true))).toContain(
      'Could not reach the CMS',
    )
  })
})
