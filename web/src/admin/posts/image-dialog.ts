import type { Editor } from '@tiptap/core'
import { byId } from '../admin-shell'
import {
  ALL_IMAGE_MIME_TYPES,
  defaultStorageStatus,
  resolveUploadMimeType,
  storageUnavailableMessage,
  uploadBlogAsset,
  validateUploadFile,
  type AssetStorageStatusState,
} from './asset-upload'

interface SelectedImage {
  src: string
  alt: string
  width: number
  height: number
  caption: string
}

/** Modal for uploading a new blog figure or editing an existing selected figure. */
export function mountImageDialog(getEditor: () => Editor | undefined) {
  const dialog = byId<HTMLDialogElement>('image-dialog')
  const title = byId('image-dialog-title')
  const form = dialog.querySelector('form')!
  const fileInput = byId<HTMLInputElement>('image-file')
  const preview = byId<HTMLImageElement>('image-preview')
  const previewBox = byId('image-preview-box')
  const altInput = byId<HTMLInputElement>('image-alt')
  const captionInput = byId<HTMLInputElement>('image-caption')
  const error = byId('image-error')
  const submit = byId<HTMLButtonElement>('image-submit')
  const remove = byId<HTMLButtonElement>('image-remove')
  const cancel = byId<HTMLButtonElement>('image-cancel')

  let editing: SelectedImage | null = null
  let uploading = false
  let previewUrl = ''
  let storageStatus: AssetStorageStatusState = {
    ...defaultStorageStatus(),
    enabled: true,
  }

  function close() {
    if (uploading) return
    dialog.close()
    getEditor()?.view.focus()
  }

  function showError(message: string) {
    error.textContent = message
    error.hidden = !message
  }

  function uploadRules() {
    return {
      allowedMimeTypes:
        storageStatus.acceptedMimeTypes.length > 0
          ? storageStatus.acceptedMimeTypes
          : ALL_IMAGE_MIME_TYPES,
      maxBytesByType: storageStatus.maxBytes,
    }
  }

  function showPreview(src: string, alt = '') {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    previewUrl = src.startsWith('blob:') ? src : ''
    if (src) preview.src = src
    else preview.removeAttribute('src')
    preview.alt = alt
    previewBox.hidden = !src
  }

  /** Previews the chosen file and reports a problem before any upload. */
  function showChosenFile() {
    const file = fileInput.files?.[0]
    if (!file) {
      showPreview(editing?.src ?? '', editing?.alt)
      showError('')
      return
    }
    showPreview(resolveUploadMimeType(file) ? URL.createObjectURL(file) : '')
    try {
      validateUploadFile(file, uploadRules())
      showError('')
    } catch (problem) {
      showError(problem instanceof Error ? problem.message : 'Choose another file.')
    }
  }

  function readSelectedImage(editor: Editor): SelectedImage | null {
    if (!editor.isActive('image')) return null
    const attrs = editor.getAttributes('image')
    if (
      typeof attrs.src !== 'string' ||
      typeof attrs.width !== 'number' ||
      typeof attrs.height !== 'number'
    ) {
      return null
    }
    return {
      src: attrs.src,
      alt: typeof attrs.alt === 'string' ? attrs.alt : '',
      width: attrs.width,
      height: attrs.height,
      caption: typeof attrs.caption === 'string' ? attrs.caption : '',
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const editor = getEditor()
    if (!editor || uploading) return

    const file = fileInput.files?.[0]
    const alt = altInput.value.trim()
    const caption = captionInput.value.trim()

    if (!editing && !file) {
      showError('Choose an SVG, WebP, PNG, or JPEG file to upload.')
      fileInput.focus()
      return
    }
    if (!alt) {
      showError('Add descriptive alt text so readers understand the figure.')
      altInput.focus()
      return
    }

    showError('')
    let attrs: SelectedImage
    if (file) {
      if (!storageStatus.enabled) {
        showError(storageUnavailableMessage(storageStatus))
        return
      }
      uploading = true
      submit.disabled = true
      submit.textContent = 'Uploading…'
      try {
        const uploaded = await uploadBlogAsset(file, uploadRules())
        attrs = {
          src: uploaded.src,
          alt,
          width: uploaded.width,
          height: uploaded.height,
          caption,
        }
      } catch (uploadError) {
        showError(
          uploadError instanceof Error
            ? uploadError.message
            : 'Upload failed. Try again.',
        )
        return
      } finally {
        uploading = false
        submit.disabled = false
        submit.textContent = editing ? 'Save image' : 'Insert image'
      }
    } else if (editing) {
      attrs = { ...editing, alt, caption }
    } else {
      return
    }

    if (editing) {
      editor.chain().focus().updateAttributes('image', attrs).run()
    } else {
      editor
        .chain()
        .focus()
        .insertContent({ type: 'image', attrs })
        .run()
    }
    close()
  })

  remove.addEventListener('click', () => {
    const editor = getEditor()
    if (!editor || uploading) return
    editor.chain().focus().deleteSelection().run()
    close()
  })

  fileInput.addEventListener('change', showChosenFile)
  cancel.addEventListener('click', close)
  dialog.addEventListener('close', () => showPreview(''))
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close()
  })

  return {
    setStorageStatus(status: AssetStorageStatusState) {
      storageStatus = status
      fileInput.disabled = !status.enabled
    },
    open() {
      const editor = getEditor()
      if (!editor) return
      editing = readSelectedImage(editor)
      fileInput.value = ''
      showError(
        !storageStatus.enabled && !editing
          ? storageUnavailableMessage(storageStatus)
          : '',
      )
      if (editing) {
        title.textContent = 'Edit image'
        submit.textContent = 'Save image'
        showPreview(editing.src, editing.alt)
        altInput.value = editing.alt
        captionInput.value = editing.caption
        remove.hidden = false
      } else {
        title.textContent = 'Insert image'
        submit.textContent = 'Insert image'
        showPreview('')
        altInput.value = ''
        captionInput.value = ''
        remove.hidden = true
      }
      submit.disabled = !storageStatus.enabled && !editing
      dialog.showModal()
      if (editing) altInput.focus()
      else fileInput.focus()
    },
  }
}
