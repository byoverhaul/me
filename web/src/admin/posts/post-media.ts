import { byId } from '../admin-shell'
import {
  ALL_IMAGE_MIME_TYPES,
  OG_IMAGE_MIME_TYPES,
  uploadBlogAsset,
} from './asset-upload'
import type {
  AdminPost,
  PostAssetMedia,
  PostCoverMedia,
} from './post-types'

export interface PostMediaValues {
  coverAssetId: string | null
  coverAlt: string
  ogAssetId: string | null
}

/** Manages the post cover image and Open Graph card controls in the sidebar. */
export function mountPostMedia(onChange: () => void) {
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
  let storageEnabled = true
  let uploadingCover = false
  let uploadingOg = false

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
    coverUpload.disabled = !storageEnabled || uploadingCover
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
    ogUpload.disabled = !storageEnabled || uploadingOg
  }

  function showError(element: HTMLElement, message: string) {
    element.textContent = message
    element.hidden = !message
  }

  coverUpload.addEventListener('click', () => {
    if (!storageEnabled || uploadingCover) return
    coverInput.click()
  })

  coverInput.addEventListener('change', async () => {
    const file = coverInput.files?.[0]
    coverInput.value = ''
    if (!file) return
    showError(coverError, '')
    uploadingCover = true
    renderCover()
    try {
      const uploaded = await uploadBlogAsset(file, ALL_IMAGE_MIME_TYPES)
      cover = {
        id: uploaded.id,
        src: uploaded.src,
        alt: coverAltInput.value.trim(),
        mimeType: uploaded.mimeType,
        width: uploaded.width,
        height: uploaded.height,
      }
      onChange()
    } catch (error) {
      showError(
        coverError,
        error instanceof Error ? error.message : 'Cover upload failed.',
      )
    } finally {
      uploadingCover = false
      renderCover()
    }
  })

  coverRemove.addEventListener('click', () => {
    cover = null
    coverAltInput.value = ''
    showError(coverError, '')
    renderCover()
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
    if (!storageEnabled || uploadingOg) return
    ogInput.click()
  })

  ogInput.addEventListener('change', async () => {
    const file = ogInput.files?.[0]
    ogInput.value = ''
    if (!file) return
    showError(ogError, '')
    uploadingOg = true
    renderOg()
    try {
      const uploaded = await uploadBlogAsset(file, OG_IMAGE_MIME_TYPES)
      og = {
        id: uploaded.id,
        src: uploaded.src,
        mimeType: uploaded.mimeType,
        width: uploaded.width,
        height: uploaded.height,
      }
      onChange()
    } catch (error) {
      showError(
        ogError,
        error instanceof Error ? error.message : 'Social card upload failed.',
      )
    } finally {
      uploadingOg = false
      renderOg()
    }
  })

  ogRemove.addEventListener('click', () => {
    og = null
    showError(ogError, '')
    renderOg()
    onChange()
  })

  return {
    setStorageEnabled(enabled: boolean) {
      storageEnabled = enabled
      storageNotice.hidden = enabled
      renderCover()
      renderOg()
    },
    load(post: AdminPost | undefined) {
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
