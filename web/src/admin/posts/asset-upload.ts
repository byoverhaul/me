import { CMS_ENDPOINTS, UPLOAD_TIMEOUT_MS } from '../../lib/constants'
import { adminFetch } from '../admin-shell'
import {
  ALL_IMAGE_MIME_TYPES,
  defaultStorageStatus,
  OG_IMAGE_MIME_TYPES,
  resolveUploadMimeType,
  storageUnavailableMessage,
  validateUploadFile,
  type AssetStorageStatusState,
  type UploadValidationOptions,
} from './asset-validation'
import {
  errorMessage,
  type AssetStorageStatus,
  type UploadedAsset,
} from './post-types'

export {
  ALL_IMAGE_MIME_TYPES,
  defaultStorageStatus,
  OG_IMAGE_MIME_TYPES,
  resolveUploadMimeType,
  storageUnavailableMessage,
  validateUploadFile,
  type AssetStorageStatusState,
}

export interface UploadBlogAssetOptions extends UploadValidationOptions {
  signal?: AbortSignal
}

export async function fetchAssetStorageStatus(): Promise<AssetStorageStatusState> {
  try {
    const response = await adminFetch(CMS_ENDPOINTS.adminAssetStatus)
    if (!response.ok) {
      return defaultStorageStatus(true)
    }
    const status = (await response.json()) as AssetStorageStatus
    return { ...status, unavailable: false }
  } catch {
    return defaultStorageStatus(true)
  }
}

export async function uploadBlogAsset(
  file: File,
  options: UploadBlogAssetOptions = {},
): Promise<UploadedAsset> {
  const mimeType = validateUploadFile(file, options)
  const timeoutSignal = AbortSignal.timeout(UPLOAD_TIMEOUT_MS)
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutSignal])
    : timeoutSignal

  const response = await adminFetch(CMS_ENDPOINTS.adminAssets, {
    method: 'POST',
    headers: { 'Content-Type': mimeType },
    body: file,
    signal,
  })
  if (!response.ok) {
    throw new Error(
      await errorMessage(response, 'Could not upload the asset. Try again.'),
    )
  }
  return (await response.json()) as UploadedAsset
}

/**
 * Best-effort delete for an unreferenced upload discarded in the editor.
 * Uses `keepalive` so cleanup still completes across immediate navigation.
 */
export async function deleteBlogAsset(id: string): Promise<boolean> {
  try {
    const response = await adminFetch(CMS_ENDPOINTS.adminAsset(id), {
      method: 'DELETE',
      keepalive: true,
    })
    return response.ok
  } catch {
    return false
  }
}
