import { Injectable } from '@nestjs/common'
import { Database } from '../database/database'
import type { AssetMimeType } from './asset-inspector'

export type PostAssetRole = 'inline' | 'cover' | 'og'
export type AssetState = 'uploading' | 'ready' | 'deleting'

export type ClaimSingleAssetResult =
  | { status: 'claimed'; asset: AssetRecord }
  | { status: 'not_found' }
  | { status: 'referenced' }
  | { status: 'uploading' }

export interface AssetRecord {
  id: string
  objectKey: string
  mimeType: AssetMimeType
  byteSize: number
  width: number
  height: number
  createdAt: string
  expiresAt: string | null
  state: AssetState
}

export interface PostAssetRef {
  assetId: string
  role: PostAssetRole
}

interface AssetRow {
  id: string
  object_key: string
  mime_type: AssetMimeType
  byte_size: number
  width: number
  height: number
  created_at: string
  expires_at: string | null
  state: AssetState
}

const FIND_MANY_CHUNK_SIZE = 500

function toAsset(row: AssetRow): AssetRecord {
  return {
    id: row.id,
    objectKey: row.object_key,
    mimeType: row.mime_type,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    state: row.state,
  }
}

@Injectable()
export class AssetsRepository {
  constructor(private readonly database: Database) {}

  private get db() {
    return this.database.connection
  }

  insert(asset: AssetRecord): AssetRecord {
    const row = this.db
      .query<
        AssetRow,
        {
          id: string
          object_key: string
          mime_type: AssetMimeType
          byte_size: number
          width: number
          height: number
          created_at: string
          expires_at: string | null
          state: AssetState
        }
      >(
        `INSERT INTO assets (id, object_key, mime_type, byte_size, width, height, created_at, expires_at, state)
         VALUES ($id, $object_key, $mime_type, $byte_size, $width, $height, $created_at, $expires_at, $state)
         RETURNING *`,
      )
      .get({
        id: asset.id,
        object_key: asset.objectKey,
        mime_type: asset.mimeType,
        byte_size: asset.byteSize,
        width: asset.width,
        height: asset.height,
        created_at: asset.createdAt,
        expires_at: asset.expiresAt,
        state: asset.state,
      })!
    return toAsset(row)
  }

  /** Returns an uploaded, ready asset (hides in-flight uploads and deleting rows). */
  find(id: string): AssetRecord | undefined {
    const row = this.db
      .query<AssetRow, { id: string }>(
        `SELECT * FROM assets WHERE id = $id AND state = 'ready'`,
      )
      .get({ id })
    return row ? toAsset(row) : undefined
  }

  /** Returns ready assets matching `ids`, chunked to stay well under SQLite variable limits. */
  findMany(ids: readonly string[]): Map<string, AssetRecord> {
    const unique = [...new Set(ids)]
    const result = new Map<string, AssetRecord>()
    for (let i = 0; i < unique.length; i += FIND_MANY_CHUNK_SIZE) {
      const chunk = unique.slice(i, i + FIND_MANY_CHUNK_SIZE)
      const placeholders = chunk.map(() => '?').join(', ')
      const rows = this.db
        .query<AssetRow, string[]>(
          `SELECT * FROM assets WHERE state = 'ready' AND id IN (${placeholders})`,
        )
        .all(...chunk)
      for (const row of rows) {
        result.set(row.id, toAsset(row))
      }
    }
    return result
  }

  markReady(id: string, expiresAtIso: string): boolean {
    return (
      this.db
        .query<unknown, { id: string; expires_at: string }>(
          `UPDATE assets
           SET state = 'ready', expires_at = $expires_at
           WHERE id = $id AND state = 'uploading'`,
        )
        .run({ id, expires_at: expiresAtIso }).changes === 1
    )
  }

  markDeleting(id: string, nowIso: string): void {
    this.db
      .query<unknown, { id: string; now: string }>(
        `UPDATE assets
         SET state = 'deleting', expires_at = $now
         WHERE id = $id AND state != 'deleting'`,
      )
      .run({ id, now: nowIso })
  }

  assetIdsForPost(postId: number): string[] {
    return this.db
      .query<{ asset_id: string }, { post_id: number }>(
        'SELECT DISTINCT asset_id FROM post_assets WHERE post_id = $post_id',
      )
      .all({ post_id: postId })
      .map((row) => row.asset_id)
  }

  /**
   * Synchronizes `post_assets` for one post inside a transaction: clears expiry
   * on newly referenced assets, schedules expiry on any removed asset that no
   * other post references, and returns the newly unreferenced asset IDs.
   */
  syncPostAssets(
    postId: number,
    refs: readonly PostAssetRef[],
    detachedExpiresAtIso: string,
  ): string[] {
    const run = this.db.transaction(() => {
      const previousIds = this.assetIdsForPost(postId)
      this.db
        .query<unknown, { post_id: number }>(
          'DELETE FROM post_assets WHERE post_id = $post_id',
        )
        .run({ post_id: postId })

      const insertRef = this.db.query<
        unknown,
        { post_id: number; asset_id: string; role: PostAssetRole }
      >(
        `INSERT OR IGNORE INTO post_assets (post_id, asset_id, role)
         VALUES ($post_id, $asset_id, $role)`,
      )
      const clearExpiry = this.db.query<unknown, { id: string }>(
        `UPDATE assets SET expires_at = NULL WHERE id = $id AND state = 'ready'`,
      )

      const currentIds = new Set<string>()
      for (const ref of refs) {
        insertRef.run({
          post_id: postId,
          asset_id: ref.assetId,
          role: ref.role,
        })
        currentIds.add(ref.assetId)
      }
      for (const id of currentIds) {
        clearExpiry.run({ id })
      }

      const removed = previousIds.filter((id) => !currentIds.has(id))
      return this.scheduleExpiryIfUnreferenced(removed, detachedExpiresAtIso)
    })
    return run()
  }

  /**
   * Schedules cleanup for assets left unreferenced after post deletion and
   * returns the newly unreferenced asset IDs.
   */
  releaseUnreferencedAssets(
    assetIds: readonly string[],
    detachedExpiresAtIso: string,
  ): string[] {
    if (assetIds.length === 0) return []
    const run = this.db.transaction(() =>
      this.scheduleExpiryIfUnreferenced(assetIds, detachedExpiresAtIso),
    )
    return run()
  }

  /**
   * Atomically transitions eligible expired/abandoned rows to `deleting` with a
   * lease expiry before any remote storage delete runs, so concurrent post saves
   * cannot attach them and overlapping sweepers do not double-claim them.
   */
  claimForDeletion(
    nowIso: string,
    limit: number,
    leaseUntilIso = nowIso,
  ): AssetRecord[] {
    return this.db.transaction(() => {
      const candidates = this.db
        .query<AssetRow, { now: string; limit: number }>(
          `SELECT a.* FROM assets a
           WHERE a.expires_at IS NOT NULL
             AND a.expires_at <= $now
             AND (
               a.state = 'deleting'
               OR (
                 a.state IN ('ready', 'uploading')
                 AND NOT EXISTS (
                   SELECT 1 FROM post_assets pa WHERE pa.asset_id = a.id
                 )
               )
             )
           ORDER BY a.expires_at ASC
           LIMIT $limit`,
        )
        .all({ now: nowIso, limit })

      const mark = this.db.query<unknown, { id: string; lease_until: string }>(
        `UPDATE assets
         SET state = 'deleting', expires_at = $lease_until
         WHERE id = $id`,
      )
      for (const row of candidates) {
        mark.run({ id: row.id, lease_until: leaseUntilIso })
        row.state = 'deleting'
        row.expires_at = leaseUntilIso
      }
      return candidates.map(toAsset)
    })()
  }

  /**
   * Atomically claims specific due unreferenced asset IDs for immediate
   * deletion (e.g. right after a post save or delete detaches them).
   */
  claimIdsForDeletion(
    ids: readonly string[],
    nowIso: string,
    leaseUntilIso: string,
  ): AssetRecord[] {
    const unique = [...new Set(ids)]
    if (unique.length === 0) return []
    return this.db.transaction(() => {
      const claimed: AssetRecord[] = []
      const mark = this.db.query<unknown, { id: string; lease_until: string }>(
        `UPDATE assets
         SET state = 'deleting', expires_at = $lease_until
         WHERE id = $id`,
      )
      for (let i = 0; i < unique.length; i += FIND_MANY_CHUNK_SIZE) {
        const chunk = unique.slice(i, i + FIND_MANY_CHUNK_SIZE)
        const placeholders = chunk.map(() => '?').join(', ')
        const rows = this.db
          .query<AssetRow, string[]>(
            `SELECT a.* FROM assets a
             WHERE a.id IN (${placeholders})
               AND a.expires_at IS NOT NULL
               AND a.expires_at <= ?
               AND (
                 a.state = 'deleting'
                 OR (
                   a.state = 'ready'
                   AND NOT EXISTS (
                     SELECT 1 FROM post_assets pa WHERE pa.asset_id = a.id
                   )
                 )
               )`,
          )
          .all(...chunk, nowIso)
        for (const row of rows) {
          mark.run({ id: row.id, lease_until: leaseUntilIso })
          row.state = 'deleting'
          row.expires_at = leaseUntilIso
          claimed.push(toAsset(row))
        }
      }
      return claimed
    })()
  }

  /**
   * Atomically claims one unreferenced `ready` asset for immediate deletion.
   * Rejects any asset still referenced by a post so live posts never break.
   */
  claimUnreferencedById(
    id: string,
    leaseUntilIso: string,
  ): ClaimSingleAssetResult {
    return this.db.transaction((): ClaimSingleAssetResult => {
      const row = this.db
        .query<AssetRow, { id: string }>(`SELECT * FROM assets WHERE id = $id`)
        .get({ id })
      if (!row || row.state === 'deleting') {
        return { status: 'not_found' }
      }
      if (row.state === 'uploading') {
        return { status: 'uploading' }
      }
      const ref = this.db
        .query<{ found: number }, { id: string }>(
          `SELECT 1 AS found FROM post_assets WHERE asset_id = $id LIMIT 1`,
        )
        .get({ id })
      if (ref) {
        return { status: 'referenced' }
      }
      this.db
        .query<unknown, { id: string; lease_until: string }>(
          `UPDATE assets
           SET state = 'deleting', expires_at = $lease_until
           WHERE id = $id AND state = 'ready'`,
        )
        .run({ id, lease_until: leaseUntilIso })
      return {
        status: 'claimed',
        asset: toAsset({
          ...row,
          state: 'deleting',
          expires_at: leaseUntilIso,
        }),
      }
    })()
  }

  deleteClaimed(id: string): boolean {
    return (
      this.db
        .query<unknown, { id: string }>(
          `DELETE FROM assets WHERE id = $id AND state = 'deleting'`,
        )
        .run({ id }).changes === 1
    )
  }

  deferDeletion(id: string, retryAtIso: string): void {
    this.db
      .query<unknown, { id: string; retry_at: string }>(
        `UPDATE assets SET expires_at = $retry_at WHERE id = $id AND state = 'deleting'`,
      )
      .run({ id, retry_at: retryAtIso })
  }

  private scheduleExpiryIfUnreferenced(
    assetIds: readonly string[],
    expiresAtIso: string,
  ): string[] {
    const update = this.db.query<unknown, { id: string; expires_at: string }>(
      `UPDATE assets
       SET expires_at = $expires_at
       WHERE id = $id
         AND state = 'ready'
         AND expires_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM post_assets pa WHERE pa.asset_id = assets.id
         )`,
    )
    const scheduled: string[] = []
    for (const id of new Set(assetIds)) {
      if (update.run({ id, expires_at: expiresAtIso }).changes === 1) {
        scheduled.push(id)
      }
    }
    return scheduled
  }
}
