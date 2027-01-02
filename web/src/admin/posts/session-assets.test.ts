import { describe, expect, test } from 'bun:test'
import {
  collectPostAssetIds,
  createSessionAssetTracker,
} from './session-assets'

const ID_A = '0190a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a51'
const ID_B = '0190a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a52'
const ID_C = '0190a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a53'
const ID_SAVED = '0190a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a54'

describe('createSessionAssetTracker', () => {
  test('deletes unsaved uploads immediately on discard, but leaves saved assets untouched', () => {
    const deleted: string[] = []
    const tracker = createSessionAssetTracker((id) => deleted.push(id))

    tracker.trackUpload(ID_A)
    tracker.discardIfUnsaved(ID_SAVED) // Not uploaded this session (already saved)
    expect(deleted).toEqual([])

    tracker.discardIfUnsaved(ID_A)
    tracker.discardIfUnsaved(ID_A) // Idempotent
    expect(deleted).toEqual([ID_A])
  })

  test('deletes discarded inline uploads on save while keeping saved and still-live uploads', () => {
    const deleted: string[] = []
    const tracker = createSessionAssetTracker((id) => deleted.push(id))

    tracker.trackUpload(ID_A) // kept and saved
    tracker.trackUpload(ID_B) // removed before save
    tracker.trackUpload(ID_C) // uploaded while save was in flight (still live)

    tracker.reconcileSaved([ID_A], [ID_A, ID_C])
    expect(deleted).toEqual([ID_B])

    // ID_A is now server-owned; discarding it later before save must not delete early
    tracker.discardIfUnsaved(ID_A)
    expect(deleted).toEqual([ID_B])

    // ID_C was still live, so discarding it later still deletes it
    tracker.discardIfUnsaved(ID_C)
    expect(deleted).toEqual([ID_B, ID_C])
  })

  test('deletes cancelled orphan uploads and remaining uploads on discardAll', () => {
    const deleted: string[] = []
    const tracker = createSessionAssetTracker((id) => deleted.push(id))

    tracker.discardOrphan(ID_A)
    expect(deleted).toEqual([ID_A])

    tracker.trackUpload(ID_B)
    tracker.trackUpload(ID_C)
    tracker.discardAll()
    expect(deleted).toEqual([ID_A, ID_B, ID_C])
  })
})

describe('collectPostAssetIds', () => {
  test('combines inline, cover, and OG asset IDs', () => {
    const ids = collectPostAssetIds(
      {
        type: 'doc',
        content: [{ type: 'image', attrs: { src: `/api/assets/${ID_A}/content` } }],
      },
      ID_B,
      ID_C,
    )
    expect([...ids]).toEqual([ID_A, ID_B, ID_C])
  })
})
