export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE')

export interface StoredObjectMetadata {
  byteSize: number
  mimeType: string
  etag: string
}

export interface PutObjectInput {
  key: string
  bytes: Uint8Array
  mimeType: string
  cacheControl: string
}

export class ObjectStorageUnavailableError extends Error {
  constructor(
    message = 'Asset storage is temporarily unavailable.',
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'ObjectStorageUnavailableError'
  }
}

export interface ObjectStorage {
  put(input: PutObjectInput): Promise<void>
  stat(key: string): Promise<StoredObjectMetadata | null>
  delete(key: string): Promise<void>
  presignGet(key: string, expiresInSeconds: number): Promise<string>
  presignHead(key: string, expiresInSeconds: number): Promise<string>
}
