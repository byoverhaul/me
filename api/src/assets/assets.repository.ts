import { Injectable } from '@nestjs/common'
import { Database } from '../database/database'
import type { AssetMimeType } from './asset-inspector'

export type PostAssetRole = 'inline' | 'cover' | 'og'

export interface AssetRecord {
  id: string
  objectKey: string
  mimeType: AssetMimeType
  byteSize: number
  width: number
  height: number
  createdAt: string
  expiresAt: string | null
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
}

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
        }
      >(
        `INSERT INTO assets (id, object_key, mime_type, byte_size, width, height, created_at, expires_at)
         VALUES ($id, $object_key, $mime_type, $byte_size, $width, $height, $created_at, $expires_at)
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
      })!
    return toAsset(row)
  }

  find(id: string): AssetRecord | undefined {
    const row = this.db
      .query<AssetRow, { id: string }>('SELECT * FROM assets WHERE id = $id')
      .get({ id })
    return row ? toAsset(row) : undefined
  }

  findMany(ids: readonly string[]): Map<string, AssetRecord> {
    const unique = [...new Set(ids)]
    const result = new Map<string, AssetRecord>()
    if (unique.length === 0) return result
    const placeholders = unique.map(() => '?').join(', ')
    const rows = this.db
      .query<AssetRow, string[]>(
        `SELECT * FROM assets WHERE id IN (${placeholders})`,
      )
      .all(...unique)
    for (const row of rows) {
      result.set(row.id, toAsset(row))
    }
    return result
  }

  expireNow(id: string, nowIso: string): void {
    this.db
      .query<unknown, { id: string; now: string }>(
        'UPDATE assets SET expires_at = $now WHERE id = $id',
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
   * on newly referenced assets and schedules grace-period expiry on any removed
   * asset that no other post references.
   */
  syncPostAssets(
    postId: number,
    refs: readonly PostAssetRef[],
    graceUntilIso: string,
  ): void {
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
        'UPDATE assets SET expires_at = NULL WHERE id = $id',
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
      this.scheduleExpiryIfUnreferenced(removed, graceUntilIso)
    })
    run()
  }

  /** Schedules grace-period cleanup for assets left unreferenced after post deletion. */
  releaseUnreferencedAssets(
    assetIds: readonly string[],
    graceUntilIso: string,
  ): void {
    if (assetIds.length === 0) return
    const run = this.db.transaction(() => {
      this.scheduleExpiryIfUnreferenced(assetIds, graceUntilIso)
    })
    run()
  }

  expiredUnreferenced(nowIso: string, limit: number): AssetRecord[] {
    return this.db
      .query<AssetRow, { now: string; limit: number }>(
        `SELECT a.* FROM assets a
         WHERE a.expires_at IS NOT NULL
           AND a.expires_at <= $now
           AND NOT EXISTS (
             SELECT 1 FROM post_assets pa WHERE pa.asset_id = a.id
           )
         ORDER BY a.expires_at ASC
         LIMIT $limit`,
      )
      .all({ now: nowIso, limit })
      .map(toAsset)
  }

  deleteIfExpiredAndUnreferenced(id: string, nowIso: string): boolean {
    return (
      this.db
        .query<unknown, { id: string; now: string }>(
          `DELETE FROM assets
           WHERE id = $id
             AND expires_at IS NOT NULL
             AND expires_at <= $now
             AND NOT EXISTS (
               SELECT 1 FROM post_assets pa WHERE pa.asset_id = assets.id
             )`,
        )
        .run({ id, now: nowIso }).changes === 1
    )
  }

  private scheduleExpiryIfUnreferenced(
    assetIds: readonly string[],
    graceUntilIso: string,
  ): void {
    const update = this.db.query<unknown, { id: string; expires_at: string }>(
      `UPDATE assets
       SET expires_at = $expires_at
       WHERE id = $id
         AND expires_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM post_assets pa WHERE pa.asset_id = assets.id
         )`,
    )
    for (const id of new Set(assetIds)) {
      update.run({ id, expires_at: graceUntilIso })
    }
  }
}
