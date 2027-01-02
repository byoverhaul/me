import type { AssetMimeType, AssetStorageStatus } from './post-types'

const EXTENSION_MIME: Record<string, AssetMimeType> = {
  svg: 'image/svg+xml',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
}

const DEFAULT_MAX_BYTES: Record<AssetMimeType, number> = {
  'image/svg+xml': 512 * 1024,
  'image/webp': 5 * 1024 * 1024,
  'image/png': 5 * 1024 * 1024,
  'image/jpeg': 5 * 1024 * 1024,
}

export const ALL_IMAGE_MIME_TYPES: readonly AssetMimeType[] = [
  'image/svg+xml',
  'image/webp',
  'image/png',
  'image/jpeg',
]

export const OG_IMAGE_MIME_TYPES: readonly AssetMimeType[] = [
  'image/png',
  'image/jpeg',
]

export interface AssetStorageStatusState extends AssetStorageStatus {
  /** True when the status probe failed transiently rather than storage being unconfigured. */
  unavailable: boolean
}

export interface UploadValidationOptions {
  allowedMimeTypes?: readonly AssetMimeType[]
  maxBytesByType?: Partial<Record<AssetMimeType, number>>
}

export function resolveUploadMimeType(file: File): AssetMimeType | null {
  const declared = file.type.split(';')[0]?.trim().toLowerCase()
  if (declared && ALL_IMAGE_MIME_TYPES.includes(declared as AssetMimeType)) {
    return declared as AssetMimeType
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXTENSION_MIME[ext] ?? null
}

export function defaultStorageStatus(
  unavailable = false,
): AssetStorageStatusState {
  return {
    enabled: false,
    acceptedMimeTypes: [...ALL_IMAGE_MIME_TYPES],
    maxBytes: { ...DEFAULT_MAX_BYTES },
    unavailable,
  }
}

export function storageUnavailableMessage(
  status: AssetStorageStatusState,
): string {
  return status.unavailable
    ? 'Could not reach the CMS to verify asset storage. Reload to try again.'
    : 'Configure RustFS storage variables on the API to upload images.'
}

export function validateUploadFile(
  file: File,
  options: UploadValidationOptions = {},
): AssetMimeType {
  const allowedMimeTypes = options.allowedMimeTypes ?? ALL_IMAGE_MIME_TYPES
  const mimeType = resolveUploadMimeType(file)
  if (!mimeType || !allowedMimeTypes.includes(mimeType)) {
    const labels = allowedMimeTypes
      .map((type) => type.replace('image/', '').replace('+xml', '').toUpperCase())
      .join(', ')
    throw new Error(`Choose one of these formats: ${labels}.`)
  }
  const maxBytes =
    options.maxBytesByType?.[mimeType] ?? DEFAULT_MAX_BYTES[mimeType]
  if (file.size === 0) {
    throw new Error('The selected file is empty.')
  }
  if (file.size > maxBytes) {
    throw new Error(
      `File exceeds the ${Math.round(maxBytes / 1024)} KiB upload limit.`,
    )
  }
  return mimeType
}
