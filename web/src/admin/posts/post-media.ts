import { byId } from '../admin-shell'
import {
  ALL_IMAGE_MIME_TYPES,
  defaultStorageStatus,
  OG_IMAGE_MIME_TYPES,
  storageUnavailableMessage,
  uploadBlogAsset,
  type AssetStorageStatusState,
} from './asset-upload'
import type {
  AdminPost,
  AssetMimeType,
  PostAssetMedia,
  PostCoverMedia,
} from './post-types'

import type { SessionAssetTracker } from './session-assets'

export interface PostMediaValues {
  coverAssetId: string | null
  coverAlt: string
  ogAssetId: string | null
}

/** Manages the post cover image and Open Graph card controls in the sidebar. */
export function mountPostMedia(
  onChange: () => void,
  sessionAssets?: Pick<
    SessionAssetTracker,
    'trackUpload' | 'discardIfUnsaved' | 'discardOrphan'
  >,
) {
  const coverInput = byId<HTMLInputElement>('cover-file')
  const coverUpload = byId<HTMLButtonElement>('cover-upload')
  const coverRemove = byId<HTMLButtonElement>('cover-remove')
  const coverPreviewBox = byId('cover-preview-box')
  const coverPreview = byId<HTMLImageElement>('cover-preview')
  const coverMeta = byId('cover-meta')
  const coverAltField = byId('cover-alt-field')
  const coverAltInput = byId<HTMLInputElement>('post-cover-alt')
  const coverError = byId('cover-error')

  const ogInput = byId<HTMLInputElement>('og-file')
  const ogUpload = byId<HTMLButtonElement>('og-upload')
  const ogRemove = byId<HTMLButtonElement>('og-remove')
  const ogPreviewBox = byId('og-preview-box')
  const ogPreview = byId<HTMLImageElement>('og-preview')
  const ogMeta = byId('og-meta')
  const ogError = byId('og-error')

  const storageNotice = byId('media-storage-notice')

  let cover: PostCoverMedia | null = null
  let og: PostAssetMedia | null = null
  let storageStatus: AssetStorageStatusState = {
    ...defaultStorageStatus(),
    enabled: true,
  }
  let uploadingCover = false
  let uploadingOg = false
  let coverGeneration = 0
  let ogGeneration = 0
  let coverController: AbortController | null = null
  let ogController: AbortController | null = null

  function allowedTypes(base: readonly AssetMimeType[]): readonly AssetMimeType[] {
    const serverTypes = storageStatus.acceptedMimeTypes
    const filtered = base.filter((type) => serverTypes.includes(type))
    return filtered.length > 0 ? filtered : base
  }

  function cancelCoverUpload() {
    coverGeneration += 1
    coverController?.abort()
    coverController = null
    uploadingCover = false
  }

  function cancelOgUpload() {
    ogGeneration += 1
    ogController?.abort()
    ogController = null
    uploadingOg = false
  }

  function renderCover() {
    if (cover) {
      coverPreview.src = cover.src
      coverPreview.alt = coverAltInput.value.trim() || 'Post cover preview'
      coverMeta.textContent = `${cover.width} × ${cover.height}`
      coverPreviewBox.hidden = false
      coverAltField.hidden = false
      coverRemove.hidden = false
      coverUpload.textContent = uploadingCover ? 'Uploading…' : 'Replace cover'
    } else {
      coverPreview.removeAttribute('src')
      coverPreviewBox.hidden = true
      coverAltField.hidden = true
      coverRemove.hidden = true
      coverUpload.textContent = uploadingCover ? 'Uploading…' : 'Upload cover'
    }
    coverUpload.disabled = !storageStatus.enabled || uploadingCover
  }

  function renderOg() {
    if (og) {
      ogPreview.src = og.src
      ogPreview.alt = 'Open Graph card preview'
      ogMeta.textContent = `${og.width} × ${og.height}`
      ogPreviewBox.hidden = false
      ogRemove.hidden = false
      ogUpload.textContent = uploadingOg ? 'Uploading…' : 'Replace card'
    } else {
      ogPreview.removeAttribute('src')
      ogPreviewBox.hidden = true
      ogRemove.hidden = true
      ogUpload.textContent = uploadingOg ? 'Uploading…' : 'Upload card'
    }
    ogUpload.disabled = !storageStatus.enabled || uploadingOg
  }

  function showError(element: HTMLElement, message: string) {
    element.textContent = message
    element.hidden = !message
  }

  coverUpload.addEventListener('click', () => {
    if (!storageStatus.enabled || uploadingCover) return
    coverInput.click()
  })

  coverInput.addEventListener('change', async () => {
    const file = coverInput.files?.[0]
    coverInput.value = ''
    if (!file) return
    showError(coverError, '')
    const generation = ++coverGeneration
    const controller = new AbortController()
    coverController?.abort()
    coverController = controller
    uploadingCover = true
    renderCover()
    try {
      const uploaded = await uploadBlogAsset(file, {
        allowedMimeTypes: allowedTypes(ALL_IMAGE_MIME_TYPES),
        maxBytesByType: storageStatus.maxBytes,
        signal: controller.signal,
      })
      if (generation !== coverGeneration) {
        sessionAssets?.discardOrphan(uploaded.id)
        return
      }
      const previousId = cover?.id
      sessionAssets?.trackUpload(uploaded.id)
      cover = {
        id: uploaded.id,
        src: uploaded.src,
        alt: coverAltInput.value.trim(),
        mimeType: uploaded.mimeType,
        width: uploaded.width,
        height: uploaded.height,
      }
      sessionAssets?.discardIfUnsaved(previousId)
      onChange()
    } catch (error) {
      if (generation !== coverGeneration || controller.signal.aborted) return
      showError(
        coverError,
        error instanceof Error ? error.message : 'Cover upload failed.',
      )
    } finally {
      if (generation === coverGeneration) {
        uploadingCover = false
        coverController = null
        renderCover()
      }
    }
  })

  coverRemove.addEventListener('click', () => {
    cancelCoverUpload()
    const previousId = cover?.id
    cover = null
    coverAltInput.value = ''
    showError(coverError, '')
    renderCover()
    sessionAssets?.discardIfUnsaved(previousId)
    onChange()
  })

  coverAltInput.addEventListener('input', () => {
    if (cover) {
      cover.alt = coverAltInput.value.trim()
      coverPreview.alt = cover.alt || 'Post cover preview'
    }
    onChange()
  })

  ogUpload.addEventListener('click', () => {
    if (!storageStatus.enabled || uploadingOg) return
    ogInput.click()
  })

  ogInput.addEventListener('change', async () => {
    const file = ogInput.files?.[0]
    ogInput.value = ''
    if (!file) return
    showError(ogError, '')
    const generation = ++ogGeneration
    const controller = new AbortController()
    ogController?.abort()
    ogController = controller
    uploadingOg = true
    renderOg()
    try {
      const uploaded = await uploadBlogAsset(file, {
        allowedMimeTypes: allowedTypes(OG_IMAGE_MIME_TYPES),
        maxBytesByType: storageStatus.maxBytes,
        signal: controller.signal,
      })
      if (generation !== ogGeneration) {
        sessionAssets?.discardOrphan(uploaded.id)
        return
      }
      const previousId = og?.id
      sessionAssets?.trackUpload(uploaded.id)
      og = {
        id: uploaded.id,
        src: uploaded.src,
        mimeType: uploaded.mimeType,
        width: uploaded.width,
        height: uploaded.height,
      }
      sessionAssets?.discardIfUnsaved(previousId)
      onChange()
    } catch (error) {
      if (generation !== ogGeneration || controller.signal.aborted) return
      showError(
        ogError,
        error instanceof Error ? error.message : 'Social card upload failed.',
      )
    } finally {
      if (generation === ogGeneration) {
        uploadingOg = false
        ogController = null
        renderOg()
      }
    }
  })

  ogRemove.addEventListener('click', () => {
    cancelOgUpload()
    const previousId = og?.id
    og = null
    showError(ogError, '')
    renderOg()
    sessionAssets?.discardIfUnsaved(previousId)
    onChange()
  })

  return {
    setStorageStatus(status: AssetStorageStatusState) {
      storageStatus = status
      storageNotice.textContent = storageUnavailableMessage(status)
      storageNotice.hidden = status.enabled
      renderCover()
      renderOg()
    },
    isUploading() {
      return uploadingCover || uploadingOg
    },
    load(post: AdminPost | undefined) {
      cancelCoverUpload()
      cancelOgUpload()
      cover = post?.coverImage ? { ...post.coverImage } : null
      coverAltInput.value = post?.coverImage?.alt ?? ''
      og = post?.ogImage ? { ...post.ogImage } : null
      showError(coverError, '')
      showError(ogError, '')
      renderCover()
      renderOg()
    },
    values(): PostMediaValues {
      return {
        coverAssetId: cover?.id ?? null,
        coverAlt: cover ? coverAltInput.value.trim() : '',
        ogAssetId: og?.id ?? null,
      }
    },
  }
}
