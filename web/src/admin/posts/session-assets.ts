import { collectDocumentAssetIds } from './asset-path'

export interface SessionAssetTracker {
  /** Records an asset uploaded in this session that is not yet saved to a post. */
  trackUpload(id: string): void
  /**
   * Immediately deletes an asset if it was uploaded in this session and never
   * saved. Already-saved assets stay intact until the post itself is saved, so
   * cancelling or reloading never breaks a live post.
   */
  discardIfUnsaved(id: string | null | undefined): void
  /** Deletes an orphaned upload unconditionally (e.g. a cancelled upload race). */
  discardOrphan(id: string): void
  /**
   * Reconciles session uploads after a post save succeeds: promotes saved IDs
   * out of the tracker (now server-owned via `post_assets`) and deletes any
   * session uploads no longer present in the saved or live editor state.
   */
  reconcileSaved(savedIds: Iterable<string>, liveIds: Iterable<string>): void
  /** Deletes all remaining unsaved session uploads (e.g. on post deletion). */
  discardAll(): void
  /** Clears tracked state when loading another post. */
  reset(): void
}

/** Collects cover, OG, and inline asset IDs for one post state. */
export function collectPostAssetIds(
  document: unknown,
  coverAssetId: string | null | undefined,
  ogAssetId: string | null | undefined,
): Set<string> {
  const ids = collectDocumentAssetIds(document)
  if (coverAssetId) ids.add(coverAssetId)
  if (ogAssetId) ids.add(ogAssetId)
  return ids
}

export function createSessionAssetTracker(
  deleteAsset: (id: string) => unknown,
): SessionAssetTracker {
  const unsaved = new Set<string>()

  return {
    trackUpload(id) {
      unsaved.add(id)
    },
    discardIfUnsaved(id) {
      if (!id || !unsaved.delete(id)) return
      void deleteAsset(id)
    },
    discardOrphan(id) {
      unsaved.delete(id)
      void deleteAsset(id)
    },
    reconcileSaved(savedIds, liveIds) {
      const saved = new Set(savedIds)
      const live = new Set(liveIds)
      for (const id of [...unsaved]) {
        if (saved.has(id)) {
          unsaved.delete(id)
        } else if (!live.has(id)) {
          unsaved.delete(id)
          void deleteAsset(id)
        }
      }
    },
    discardAll() {
      for (const id of [...unsaved]) {
        unsaved.delete(id)
        void deleteAsset(id)
      }
    },
    reset() {
      unsaved.clear()
    },
  }
}
