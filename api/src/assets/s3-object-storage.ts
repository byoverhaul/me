import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Injectable, type OnModuleDestroy } from '@nestjs/common'
import type { AssetStorageConfig } from './asset-storage.config'
import {
  type ObjectStorage,
  ObjectStorageUnavailableError,
  type PutObjectInput,
  type StoredObjectMetadata,
} from './object-storage'

const DEFAULT_TIMEOUTS_MS = {
  /** Bounded connection timeout so a dead storage host never hangs requests. */
  connection: 2_000,
  /** Two attempts stay well inside proxy timeouts even on a stall. */
  response: 6_000,
}
const MAX_ATTEMPTS = 2

const UNAVAILABLE_ERROR_CODES = new Set([
  'ECONNABORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'EPIPE',
  'ERR_SOCKET_CLOSED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
])

/**
 * S3-compatible object storage adapter targeting self-hosted RustFS.
 * Uses two clients: `client` talks to the internal endpoint for API mutations,
 * while `signer` signs browser GET/HEAD URLs for `publicEndpoint`.
 */
@Injectable()
export class S3ObjectStorage implements ObjectStorage, OnModuleDestroy {
  private readonly client: S3Client
  private readonly signer: S3Client

  constructor(
    private readonly config: AssetStorageConfig,
    timeouts = DEFAULT_TIMEOUTS_MS,
  ) {
    this.client = createClient(config, config.endpoint, timeouts)
    this.signer =
      config.publicEndpoint === config.endpoint
        ? this.client
        : createClient(config, config.publicEndpoint, timeouts)
  }

  onModuleDestroy(): void {
    this.client.destroy()
    if (this.signer !== this.client) {
      this.signer.destroy()
    }
  }

  async put(input: PutObjectInput): Promise<void> {
    await this.send(() =>
      this.client.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: input.key,
          Body: input.bytes,
          ContentType: input.mimeType,
          CacheControl: input.cacheControl,
        }),
      ),
    )
  }

  async stat(key: string): Promise<StoredObjectMetadata | null> {
    try {
      const result = await this.send(() =>
        this.client.send(
          new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
        ),
      )
      return {
        byteSize: result.ContentLength ?? 0,
        mimeType: result.ContentType ?? '',
        etag: normalizeEtag(result.ETag),
      }
    } catch (error) {
      if (isNotFound(error)) return null
      throw error
    }
  }

  async delete(key: string): Promise<void> {
    await this.send(() =>
      this.client.send(
        new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }),
      ),
    )
  }

  presignGet(key: string, expiresInSeconds: number): Promise<string> {
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({ Bucket: this.config.bucket, Key: key }),
      { expiresIn: expiresInSeconds },
    )
  }

  presignHead(key: string, expiresInSeconds: number): Promise<string> {
    return getSignedUrl(
      this.signer,
      new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
      { expiresIn: expiresInSeconds },
    )
  }

  private async send<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action()
    } catch (error) {
      if (isStorageUnavailable(error)) {
        throw new ObjectStorageUnavailableError(undefined, { cause: error })
      }
      throw error
    }
  }
}

function createClient(
  config: AssetStorageConfig,
  endpoint: string,
  timeouts: typeof DEFAULT_TIMEOUTS_MS,
): S3Client {
  return new S3Client({
    region: config.region,
    endpoint,
    // One host serves every bucket, so none needs its own DNS or certificate.
    forcePathStyle: config.forcePathStyle,
    maxAttempts: MAX_ATTEMPTS,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    requestHandler: {
      connectionTimeout: timeouts.connection,
      requestTimeout: timeouts.response,
      throwOnRequestTimeout: true,
    },
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  })
}

function normalizeEtag(etag: string | undefined): string {
  return etag?.replace(/^"|"$/g, '') ?? ''
}

function isNotFound(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as {
    name?: string
    $metadata?: { httpStatusCode?: number }
  }
  return value.name === 'NotFound' || value.$metadata?.httpStatusCode === 404
}

function isStorageUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as {
    name?: string
    code?: string
    cause?: unknown
    $metadata?: { httpStatusCode?: number }
  }
  const status = value.$metadata?.httpStatusCode
  if (status !== undefined) {
    return status === 429 || (status >= 500 && status <= 599)
  }
  if (value.name === 'TimeoutError' || value.name === 'AbortError') return true
  if (
    typeof value.code === 'string' &&
    UNAVAILABLE_ERROR_CODES.has(value.code)
  ) {
    return true
  }
  return value.cause ? isStorageUnavailable(value.cause) : false
}
