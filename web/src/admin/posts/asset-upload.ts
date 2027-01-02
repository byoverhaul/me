import { adminFetch } from '../admin-shell'
import {
  errorMessage,
  type AssetMimeType,
  type AssetStorageStatus,
  type UploadedAsset,
} from './post-types'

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

export function resolveUploadMimeType(file: File): AssetMimeType | null {
  const declared = file.type.split(';')[0]?.trim().toLowerCase()
  if (declared && ALL_IMAGE_MIME_TYPES.includes(declared as AssetMimeType)) {
    return declared as AssetMimeType
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXTENSION_MIME[ext] ?? null
}

export async function fetchAssetStorageStatus(): Promise<AssetStorageStatus> {
  try {
    const response = await adminFetch('/admin/api/assets/status')
    if (!response.ok) {
      return {
        enabled: false,
        acceptedMimeTypes: [...ALL_IMAGE_MIME_TYPES],
        maxBytes: { ...DEFAULT_MAX_BYTES },
      }
    }
    return (await response.json()) as AssetStorageStatus
  } catch {
    return {
      enabled: false,
      acceptedMimeTypes: [...ALL_IMAGE_MIME_TYPES],
      maxBytes: { ...DEFAULT_MAX_BYTES },
    }
  }
}

export async function uploadBlogAsset(
  file: File,
  allowedMimeTypes: readonly AssetMimeType[] = ALL_IMAGE_MIME_TYPES,
): Promise<UploadedAsset> {
  const mimeType = resolveUploadMimeType(file)
  if (!mimeType || !allowedMimeTypes.includes(mimeType)) {
    const labels = allowedMimeTypes
      .map((type) => type.replace('image/', '').replace('+xml', '').toUpperCase())
      .join(', ')
    throw new Error(`Choose one of these formats: ${labels}.`)
  }
  const maxBytes = DEFAULT_MAX_BYTES[mimeType]
  if (file.size === 0) {
    throw new Error('The selected file is empty.')
  }
  if (file.size > maxBytes) {
    throw new Error(
      `File exceeds the ${Math.round(maxBytes / 1024)} KiB upload limit.`,
    )
  }

  const response = await adminFetch('/admin/api/assets', {
    method: 'POST',
    headers: { 'Content-Type': mimeType },
    body: file,
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) {
    throw new Error(
      await errorMessage(response, 'Could not upload the asset. Try again.'),
    )
  }
  return (await response.json()) as UploadedAsset
}
