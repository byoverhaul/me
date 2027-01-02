import type { Editor } from '@tiptap/core'
import { GapCursor } from '@tiptap/pm/gapcursor'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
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
import { displayWidthLabel, parseDisplayWidth } from './image-size'

interface SelectedImage {
  src: string
  alt: string
  width: number
  height: number
  caption: string
  displayWidth: number | null
}

/**
 * Inserts a figure at `at`, or at the cursor. A selected block is kept and the
 * figure goes after it, so images pasted in a row never replace each other.
 * The cursor ends up after the figure, so typing does not replace it.
 */
function insertImage(editor: Editor, attrs: SelectedImage, at?: number) {
  const { selection } = editor.state
  const position =
    at ?? (selection instanceof NodeSelection ? selection.to : undefined)
  const image = { type: 'image', attrs }
  const chain = editor.chain().focus()
  if (position === undefined) chain.insertContent(image).run()
  else chain.insertContentAt(position, image).run()

  const { doc, selection: inserted, tr } = editor.state
  if (!(inserted instanceof NodeSelection)) return
  const after = doc.resolve(inserted.to)
  editor.view.dispatch(
    tr.setSelection(
      after.nodeAfter?.isTextblock
        ? TextSelection.create(doc, inserted.to + 1)
        : new GapCursor(after),
    ),
  )
}

/** Modal for uploading a new blog figure or editing an existing selected figure. */
export function mountImageDialog(
  getEditor: () => Editor | undefined,
  onUpload?: (assetId: string) => void,
) {
  const dialog = byId<HTMLDialogElement>('image-dialog')
  const title = byId('image-dialog-title')
  const form = dialog.querySelector('form')!
  const fileInput = byId<HTMLInputElement>('image-file')
  const preview = byId<HTMLImageElement>('image-preview')
  const previewBox = byId('image-preview-box')
  const altInput = byId<HTMLInputElement>('image-alt')
  const captionInput = byId<HTMLInputElement>('image-caption')
  const widthInput = byId<HTMLInputElement>('image-width')
  const widthValue = byId('image-width-value')
  const widthReset = byId<HTMLButtonElement>('image-width-reset')
  const error = byId('image-error')
  const submit = byId<HTMLButtonElement>('image-submit')
  const remove = byId<HTMLButtonElement>('image-remove')
  const cancel = byId<HTMLButtonElement>('image-cancel')

  let editing: SelectedImage | null = null
  let uploading = false
  let previewUrl = ''
  let displayWidth: number | null = null
  /** Pasted or dropped files still to add, the one on screen first. */
  let queue: File[] = []
  let queueTotal = 0
  let insertAt: number | undefined
  let storageStatus: AssetStorageStatusState = {
    ...defaultStorageStatus(),
    enabled: true,
  }

  function close() {
    if (uploading) return
    queue = []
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

  function setDisplayWidth(width: number | null) {
    displayWidth = width
    const label = displayWidthLabel(width)
    widthInput.value = String(width ?? widthInput.max)
    widthInput.setAttribute('aria-valuetext', label)
    widthValue.textContent = label
    widthReset.hidden = width === null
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
      displayWidth: parseDisplayWidth(attrs.displayWidth),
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
        onUpload?.(uploaded.id)
        attrs = {
          src: uploaded.src,
          alt,
          width: uploaded.width,
          height: uploaded.height,
          caption,
          displayWidth,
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
      attrs = { ...editing, alt, caption, displayWidth }
    } else {
      return
    }

    if (editing) {
      editor.chain().focus().updateAttributes('image', attrs).run()
    } else {
      insertImage(editor, attrs, insertAt)
      insertAt = undefined
    }
    queue.shift()
    if (queue.length > 0) showQueuedFile()
    else close()
  })

  remove.addEventListener('click', () => {
    const editor = getEditor()
    if (!editor || uploading) return
    editor.chain().focus().deleteSelection().run()
    close()
  })

  fileInput.addEventListener('change', showChosenFile)
  widthInput.addEventListener('input', () =>
    setDisplayWidth(parseDisplayWidth(widthInput.value)),
  )
  widthReset.addEventListener('click', () => {
    setDisplayWidth(null)
    widthInput.focus() // The button is now hidden.
  })
  cancel.addEventListener('click', close)
  dialog.addEventListener('close', () => showPreview(''))
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close()
  })

  function prepare(image: SelectedImage | null) {
    editing = image
    fileInput.value = ''
    showPreview(image?.src ?? '', image?.alt)
    title.textContent = image ? 'Edit image' : 'Insert image'
    submit.textContent = image ? 'Save image' : 'Insert image'
    submit.disabled = !storageStatus.enabled && !image
    altInput.value = image?.alt ?? ''
    captionInput.value = image?.caption ?? ''
    setDisplayWidth(image?.displayWidth ?? null)
    remove.hidden = !image
    showError(
      !storageStatus.enabled && !image
        ? storageUnavailableMessage(storageStatus)
        : '',
    )
  }

  function showQueuedFile() {
    const file = queue[0]
    if (!file) return
    prepare(null)
    if (queueTotal > 1) {
      title.textContent = `Insert image ${queueTotal - queue.length + 1} of ${queueTotal}`
    }
    const transfer = new DataTransfer()
    transfer.items.add(file)
    fileInput.files = transfer.files
    if (storageStatus.enabled) showChosenFile()
    altInput.focus()
  }

  return {
    setStorageStatus(status: AssetStorageStatusState) {
      storageStatus = status
      fileInput.disabled = !status.enabled
    },
    open() {
      const editor = getEditor()
      if (!editor) return
      queue = []
      insertAt = undefined
      prepare(readSelectedImage(editor))
      dialog.showModal()
      if (editing) altInput.focus()
      else fileInput.focus()
    },
    /** Opens with pasted or dropped files, asking for alt text one at a time. */
    openFiles(files: File[], at?: number) {
      if (dialog.open || files.length === 0) return
      queue = [...files]
      queueTotal = files.length
      insertAt = at
      dialog.showModal()
      showQueuedFile()
    },
  }
}
