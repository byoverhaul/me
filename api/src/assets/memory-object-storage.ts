import { createHash } from 'node:crypto'
import type {
  ObjectStorage,
  PutObjectInput,
  StoredObjectMetadata,
} from './object-storage'
import { ObjectStorageUnavailableError } from './object-storage'

interface StoredEntry {
  bytes: Uint8Array
  mimeType: string
  cacheControl: string
  etag: string
}

/** In-memory S3 fake for automated tests. Never instantiated in production. */
export class MemoryObjectStorage implements ObjectStorage {
  readonly objects = new Map<string, StoredEntry>()
  failNextPut = false
  failNextDelete = false
  onDelete: ((key: string) => Promise<void> | void) | undefined

  constructor(
    private readonly publicEndpoint = 'https://media.example.test',
    private readonly bucket = 'me-dev',
  ) {}

  async put(input: PutObjectInput): Promise<void> {
    if (this.failNextPut) {
      this.failNextPut = false
      throw new ObjectStorageUnavailableError('Simulated storage write failure.')
    }
    const copy = new Uint8Array(input.bytes)
    this.objects.set(input.key, {
      bytes: copy,
      mimeType: input.mimeType,
      cacheControl: input.cacheControl,
      etag: createHash('md5').update(copy).digest('hex'),
    })
  }

  async stat(key: string): Promise<StoredObjectMetadata | null> {
    const entry = this.objects.get(key)
    if (!entry) return null
    return {
      byteSize: entry.bytes.byteLength,
      mimeType: entry.mimeType,
      etag: entry.etag,
    }
  }

  async delete(key: string): Promise<void> {
    if (this.onDelete) {
      await this.onDelete(key)
    }
    if (this.failNextDelete) {
      this.failNextDelete = false
      throw new ObjectStorageUnavailableError(
        'Simulated storage delete failure.',
      )
    }
    this.objects.delete(key)
  }

  async presignGet(key: string, expiresInSeconds: number): Promise<string> {
    return this.fakeSignedUrl('GET', key, expiresInSeconds)
  }

  async presignHead(key: string, expiresInSeconds: number): Promise<string> {
    return this.fakeSignedUrl('HEAD', key, expiresInSeconds)
  }

  private fakeSignedUrl(
    method: 'GET' | 'HEAD',
    key: string,
    expiresInSeconds: number,
  ): string {
    const signature = createHash('sha256')
      .update(`${method}:${this.bucket}/${key}:${expiresInSeconds}`)
      .digest('hex')
    return `${this.publicEndpoint}/${this.bucket}/${key}?X-Amz-Expires=${expiresInSeconds}&X-Amz-Signature=${signature}`
  }
}
