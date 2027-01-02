import { randomUUID } from 'node:crypto'
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  ASSET_MAX_BYTES,
  ASSET_MIME_TYPES,
  type AssetMimeType,
  assetContentPath,
  blogAssetObjectKey,
  inspectAsset,
  InvalidAssetError,
  isAssetId,
} from './asset-inspector'
import {
  ASSET_STORAGE_CONFIG,
  type AssetStorageConfig,
} from './asset-storage.config'
import { AssetsRepository } from './assets.repository'
import {
  OBJECT_STORAGE,
  type ObjectStorage,
  ObjectStorageUnavailableError,
} from './object-storage'
import { TtlCache } from './ttl-cache'

export interface AssetDto {
  id: string
  src: string
  mimeType: AssetMimeType
  byteSize: number
  width: number
  height: number
}

export interface AssetStorageStatusDto {
  enabled: boolean
  acceptedMimeTypes: readonly AssetMimeType[]
  maxBytes: Record<AssetMimeType, number>
}

export const ASSET_GRACE_MS = 7 * 24 * 60 * 60 * 1000
export const ASSET_REDIRECT_CACHE_CONTROL = 'public, max-age=3000'
export const ASSET_HEAD_REDIRECT_CACHE_CONTROL = 'no-store'
const UPLOAD_STALE_MS = 15 * 60 * 1000
const SIGNED_URL_TTL_SECONDS = 3600
const URL_CACHE_TTL_MS = 5 * 60 * 1000
const URL_CACHE_MAX_ENTRIES = 1024
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000
const CLEANUP_RETRY_BACKOFF_MS = 60 * 60 * 1000
const CLEANUP_BATCH_SIZE = 50
const CLEANUP_MAX_BATCHES = 10
const CLEANUP_CONCURRENCY = 5
const OBJECT_CACHE_CONTROL = 'public, max-age=31536000, immutable'

@Injectable()
export class AssetsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AssetsService.name)
  private readonly urlCache = new TtlCache<string>(URL_CACHE_MAX_ENTRIES)
  private cleanupTimer: ReturnType<typeof setInterval> | undefined
  private cleanupRunning = false

  constructor(
    private readonly repository: AssetsRepository,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage | null,
    @Inject(ASSET_STORAGE_CONFIG) private readonly config: AssetStorageConfig,
  ) {}

  onModuleInit(): void {
    if (!this.config.enabled || process.env.NODE_ENV === 'test') return
    this.cleanupTimer = setInterval(() => {
      void this.cleanup()
    }, CLEANUP_INTERVAL_MS)
    this.cleanupTimer.unref()
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = undefined
    }
  }

  status(): AssetStorageStatusDto {
    return {
      enabled: this.config.enabled,
      acceptedMimeTypes: ASSET_MIME_TYPES,
      maxBytes: ASSET_MAX_BYTES,
    }
  }

  async upload(
    bytes: Uint8Array,
    mimeType: AssetMimeType,
    now = new Date(),
  ): Promise<AssetDto> {
    if (!this.config.enabled || !this.storage) {
      throw new ServiceUnavailableException(
        'Asset storage is not configured on this server.',
      )
    }

    let inspected
    try {
      inspected = inspectAsset(bytes, mimeType)
    } catch (error) {
      if (error instanceof InvalidAssetError) {
        throw new BadRequestException(error.message)
      }
      throw error
    }

    const id = randomUUID()
    const objectKey = blogAssetObjectKey(
      this.config.objectPrefix,
      id,
      inspected.mimeType,
    )
    const createdAt = now.toISOString()
    const staleUploadAt = new Date(
      now.getTime() + UPLOAD_STALE_MS,
    ).toISOString()
    const expiresAt = new Date(now.getTime() + ASSET_GRACE_MS).toISOString()

    // Insert as `uploading` first so crashed or failed writes are invisible to
    // posts and public serving until `put()` succeeds, yet still tracked for sweep.
    this.repository.insert({
      id,
      objectKey,
      mimeType: inspected.mimeType,
      byteSize: inspected.byteSize,
      width: inspected.width,
      height: inspected.height,
      createdAt,
      expiresAt: staleUploadAt,
      state: 'uploading',
    })

    const contentType =
      inspected.mimeType === 'image/svg+xml'
        ? 'image/svg+xml; charset=utf-8'
        : inspected.mimeType

    try {
      await this.storage.put({
        key: objectKey,
        bytes,
        mimeType: contentType,
        cacheControl: OBJECT_CACHE_CONTROL,
      })
    } catch (error) {
      this.repository.markDeleting(id, createdAt)
      if (error instanceof ObjectStorageUnavailableError) {
        throw new ServiceUnavailableException(error.message)
      }
      throw error
    }

    if (!this.repository.markReady(id, expiresAt)) {
      throw new ServiceUnavailableException(
        'Uploaded asset could not be finalized. Try again.',
      )
    }

    return {
      id,
      src: assetContentPath(id),
      mimeType: inspected.mimeType,
      byteSize: inspected.byteSize,
      width: inspected.width,
      height: inspected.height,
    }
  }

  /**
   * Returns a short-lived presigned RustFS URL for a stored asset.
   * Blog assets are public by design, but must exist in SQLite.
   */
  async contentUrl(
    id: string,
    method: 'get' | 'head' = 'get',
  ): Promise<string> {
    if (!this.config.enabled || !this.storage || !isAssetId(id)) {
      throw new NotFoundException('Asset not found.')
    }
    const storage = this.storage
    return this.urlCache.getOrLoad(`${method}:${id}`, async () => {
      const asset = this.repository.find(id)
      if (!asset) throw new NotFoundException('Asset not found.')
      const url =
        method === 'head'
          ? await storage.presignHead(asset.objectKey, SIGNED_URL_TTL_SECONDS)
          : await storage.presignGet(asset.objectKey, SIGNED_URL_TTL_SECONDS)
      return { value: url, ttlMs: URL_CACHE_TTL_MS }
    })
  }

  async cleanup(now = new Date()): Promise<number> {
    if (!this.config.enabled || !this.storage || this.cleanupRunning) return 0
    this.cleanupRunning = true
    const storage = this.storage
    const nowIso = now.toISOString()
    const retryAtIso = new Date(
      now.getTime() + CLEANUP_RETRY_BACKOFF_MS,
    ).toISOString()
    let deletedCount = 0

    try {
      for (let batch = 0; batch < CLEANUP_MAX_BATCHES; batch += 1) {
        const claimed = this.repository.claimForDeletion(
          nowIso,
          CLEANUP_BATCH_SIZE,
        )
        if (claimed.length === 0) break

        for (const asset of claimed) {
          this.urlCache.delete(`get:${asset.id}`)
          this.urlCache.delete(`head:${asset.id}`)
        }

        let cursor = 0
        let unavailable = false
        const worker = async () => {
          while (cursor < claimed.length && !unavailable) {
            const asset = claimed[cursor]
            cursor += 1
            try {
              await storage.delete(asset.objectKey)
              if (this.repository.deleteClaimed(asset.id)) {
                deletedCount += 1
              }
            } catch (error) {
              this.repository.deferDeletion(asset.id, retryAtIso)
              if (error instanceof ObjectStorageUnavailableError) {
                unavailable = true
              }
              this.logger.error(
                `Failed to delete expired asset ${asset.id}.`,
                error instanceof Error ? error.stack : String(error),
              )
            }
          }
        }

        const workerCount = Math.min(CLEANUP_CONCURRENCY, claimed.length)
        await Promise.all(Array.from({ length: workerCount }, () => worker()))

        if (unavailable || claimed.length < CLEANUP_BATCH_SIZE) break
      }
      return deletedCount
    } finally {
      this.cleanupRunning = false
    }
  }
}
