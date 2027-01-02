import { Editor } from '@tiptap/core'
import {
  CMS_ENDPOINTS,
  SLUG_MAX_LENGTH,
  SLUG_PATTERN,
  WORDS_PER_MINUTE,
} from '../../lib/constants'
import { adminFetch, byId, mountAdminShell } from '../admin-shell'
import { swapText } from '../motion'
import { deleteBlogAsset, fetchAssetStorageStatus } from './asset-upload'
import { editorExtensions } from './editor-extensions'
import { mountImageDialog } from './image-dialog'
import { countSkippedImages, transferredImages } from './image-transfer'
import { mountLinkDialog } from './link-dialog'
import { mountPostMedia } from './post-media'
import {
  errorMessage,
  formatDateTime,
  STATUS_LABELS,
  type AdminPost,
} from './post-types'
import {
  collectPostAssetIds,
  createSessionAssetTracker,
} from './session-assets'
import { mountStatusActions } from './status-actions'
import { mountToolbar } from './toolbar'

const SLUG = SLUG_PATTERN
const savedTime = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })

const heading = byId('page-title')
const loading = byId('editor-loading')
const loadError = byId('editor-load-error')
const loadMessage = byId('editor-load-message')
const retry = byId<HTMLButtonElement>('editor-retry')
const form = byId<HTMLFormElement>('post-form')
const title = byId<HTMLTextAreaElement>('post-title')
const slug = byId<HTMLInputElement>('post-slug')
const slugHint = byId('post-slug-hint')
const excerpt = byId<HTMLTextAreaElement>('post-excerpt')
const toolbar = byId('post-toolbar')
const content = byId('post-content')
const statusHeading = byId('post-status')
const statusPlate = byId('post-status-plate')
const statusLabel = byId('post-status-label')
const statusDetail = byId('post-status-detail')
const saveButton = byId<HTMLButtonElement>('post-save')
const formError = byId('post-form-error')
const actionNotice = byId('post-action-notice')
const pasteNotice = byId('post-paste-notice')
const count = byId('post-count')
const saveState = byId('post-save-state')

let editor: Editor | undefined
let post: AdminPost | undefined
let savedSnapshot = ''
let savedAt: Date | undefined
let slugEdited = false
let busy = false

const sessionAssets = createSessionAssetTracker(deleteBlogAsset)
const linkDialog = mountLinkDialog(() => editor)
const imageDialog = mountImageDialog(
  () => editor,
  (id) => sessionAssets.trackUpload(id),
)
const postMedia = mountPostMedia(updateProgress, sessionAssets)

function slugify(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/^-+|-+$/g, '')
}

function snapshot() {
  const media = postMedia.values()
  return JSON.stringify({
    title: title.value.trim(),
    slug: slug.value,
    excerpt: excerpt.value.trim(),
    content: editor?.getJSON(),
    coverAssetId: media.coverAssetId,
    coverAlt: media.coverAlt,
    ogAssetId: media.ogAssetId,
  })
}

function isDirty() {
  return Boolean(editor) && snapshot() !== savedSnapshot
}

function wordCount() {
  const text = editor?.getText({ blockSeparator: '\n\n' }) ?? ''
  return text.split(/\s+/u).filter(Boolean).length
}

function updateProgress() {
  const words = wordCount()
  const minutes = Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
  count.textContent = `${words} ${words === 1 ? 'word' : 'words'}, ${minutes} min read`
  if (busy) return
  const dirty = isDirty()
  swapText(
    saveState,
    dirty
      ? 'Unsaved changes'
      : savedAt
        ? `Saved at ${savedTime.format(savedAt)}`
        : post
          ? 'No changes'
          : 'Not saved yet',
  )
  saveState.dataset.dirty = String(dirty)
}

function statusDescription(current: AdminPost | undefined) {
  if (!current || current.status === 'draft') return 'Only you can see drafts.'
  const when = current.publishedAt ? formatDateTime(current.publishedAt) : ''
  switch (current.status) {
    case 'scheduled':
      return `Goes live ${when}.`
    case 'published':
      return `Live on the blog since ${when}.`
    case 'archived':
      return 'Hidden from the blog. The content is kept.'
  }
}

/** Grows the title with its text, so a long one wraps instead of scrolling. */
function fitTitle() {
  title.style.height = 'auto'
  title.style.height = `${title.scrollHeight}px`
}

/** Reflects the saved post in the form chrome. */
function showPost(current: AdminPost) {
  const status = current.status
  // Set only when a saved post changes status, not when the page opens.
  if (post && post.status !== status) {
    statusHeading.removeAttribute('data-changed')
    void statusHeading.offsetWidth // Restarts the animation.
    statusHeading.setAttribute('data-changed', '')
  }
  post = current
  heading.textContent = 'Edit post'
  statusPlate.dataset.status = status
  statusLabel.textContent = STATUS_LABELS[status]
  statusDetail.textContent = statusDescription(current)
  saveButton.textContent = status === 'draft' ? 'Save draft' : 'Save changes'
  slug.readOnly = current.slugLocked
  slugHint.textContent = current.slugLocked
    ? 'Locked after publishing so existing links keep working.'
    : 'Lowercase letters, numbers, and hyphens.'
  statusActions.render()
  updateProgress()
}

function showFormError(message: string) {
  formError.textContent = message
  formError.hidden = !message
  if (message) actionNotice.textContent = ''
}

function setBusy(label: string | false) {
  busy = Boolean(label)
  saveButton.disabled = busy
  form.setAttribute('aria-busy', String(busy))
  if (label) swapText(saveState, label)
  else updateProgress()
}

function validate() {
  if (!title.value.trim()) {
    title.focus()
    return 'Add a title.'
  }
  if (slug.value && !SLUG.test(slug.value)) {
    slug.focus()
    return 'Slug must use lowercase letters, numbers, and single hyphens.'
  }
  return ''
}

/** Saves the form. Resolves to the saved post, or undefined on failure. */
async function save(): Promise<AdminPost | undefined> {
  if (!editor || busy) return undefined
  if (postMedia.isUploading()) {
    showFormError('Wait for the image upload to finish before saving.')
    return undefined
  }
  const problem = validate()
  showFormError(problem)
  if (problem) return undefined

  const requestSnapshot = snapshot()
  const media = postMedia.values()
  const body = {
    title: title.value.trim(),
    slug: slug.value || undefined,
    excerpt: excerpt.value.trim(),
    content: editor.getJSON(),
    coverAssetId: media.coverAssetId,
    coverAlt: media.coverAlt,
    ogAssetId: media.ogAssetId,
    ...(post && { updatedAt: post.updatedAt }),
  }
  setBusy('Saving…')
  try {
    const response = await adminFetch(
      post ? CMS_ENDPOINTS.adminPost(post.id) : CMS_ENDPOINTS.adminPosts,
      { method: post ? 'PUT' : 'POST', body: JSON.stringify(body) },
    )
    if (!response.ok) {
      showFormError(await errorMessage(response, 'Could not save the post. Try again.'))
      return undefined
    }
    const saved = (await response.json()) as AdminPost
    const currentMedia = postMedia.values()
    sessionAssets.reconcileSaved(
      collectPostAssetIds(
        saved.content,
        saved.coverImage?.id,
        saved.ogImage?.id,
      ),
      collectPostAssetIds(
        editor.getJSON(),
        currentMedia.coverAssetId,
        currentMedia.ogAssetId,
      ),
    )
    if (!post) history.replaceState(null, '', `?id=${saved.id}`)
    // Edits made while the request was in flight stay unsaved.
    const unchanged = snapshot() === requestSnapshot
    slug.value = saved.slug
    savedSnapshot = unchanged ? snapshot() : requestSnapshot
    savedAt = new Date()
    pasteNotice.textContent = ''
    showPost(saved)
    return saved
  } catch {
    showFormError('Could not reach the CMS. Check your connection and try again.')
    return undefined
  } finally {
    setBusy(false)
  }
}

async function exclusive<T>(label: string, task: () => Promise<T>) {
  if (busy) return undefined
  setBusy(label)
  try {
    return await task()
  } finally {
    setBusy(false)
  }
}

const statusActions = mountStatusActions({
  current: () => post,
  saveIfNeeded: async () => (!post || isDirty() ? save() : post),
  exclusive,
  apply: showPost,
  showError: showFormError,
  discard() {
    sessionAssets.discardAll()
    savedSnapshot = snapshot()
  },
})

/** Says when pasted content arrives without its images. */
function reportSkippedImages(transfer: DataTransfer | null) {
  const skipped = countSkippedImages(transfer)
  const images = skipped === 1 ? '1 image was' : `${skipped} images were`
  pasteNotice.textContent = skipped
    ? `${images} left out because only uploaded images can be saved. Copy each image on its own, or save it and drop the file here.`
    : ''
  return skipped
}

function createEditor(document: AdminPost['content'] | undefined) {
  editor = new Editor({
    element: content,
    extensions: editorExtensions,
    content: document ?? '',
    injectCSS: false,
    editorProps: {
      attributes: {
        class: 'prose-post post-prosemirror',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': 'post-content-label',
      },
      handleKeyDown(_view, event) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          linkDialog.open()
          return true
        }
        return false
      },
      handlePaste(_view, event, slice) {
        const images = transferredImages(event.clipboardData)
        if (images.length === 0) {
          const skipped = reportSkippedImages(event.clipboardData)
          // Nothing is left to paste, so keep the current selection.
          return skipped > 0 && slice.size === 0
        }
        pasteNotice.textContent = ''
        imageDialog.openFiles(images)
        return true
      },
      handleDrop(view, event, slice) {
        // A block dragged within the editor moves as usual.
        if (view.dragging) return false
        const images = transferredImages(event.dataTransfer)
        if (images.length === 0) {
          const skipped = reportSkippedImages(event.dataTransfer)
          return skipped > 0 && slice.size === 0
        }
        pasteNotice.textContent = ''
        const target = { left: event.clientX, top: event.clientY }
        imageDialog.openFiles(images, view.posAtCoords(target)?.pos)
        return true
      },
    },
    onUpdate: updateProgress,
  })
  mountToolbar(toolbar, editor, {
    openLink: linkDialog.open,
    openImage: imageDialog.open,
  })
}

async function load() {
  const id = Number(new URLSearchParams(location.search).get('id'))
  loading.hidden = false
  loadError.hidden = true
  form.hidden = true

  const statusPromise = fetchAssetStorageStatus()
  let existing: AdminPost | undefined
  if (id) {
    try {
      const response = await adminFetch(CMS_ENDPOINTS.adminPost(id))
      if (response.status === 404 || response.status === 400) {
        loadMessage.textContent = 'This post no longer exists.'
        retry.hidden = true
        throw new Error('Missing post')
      }
      if (!response.ok) throw new Error('Post lookup failed')
      existing = (await response.json()) as AdminPost
    } catch {
      loading.hidden = true
      loadError.hidden = false
      return
    }
  }

  const storageStatus = await statusPromise
  imageDialog.setStorageStatus(storageStatus)
  postMedia.setStorageStatus(storageStatus)

  if (!editor) createEditor(existing?.content)
  else editor.commands.setContent(existing?.content ?? '')
  title.value = existing?.title ?? ''
  slug.value = existing?.slug ?? ''
  excerpt.value = existing?.excerpt ?? ''
  postMedia.load(existing)
  sessionAssets.reset()
  slugEdited = Boolean(existing)
  savedSnapshot = snapshot()
  if (existing) showPost(existing)
  else updateProgress()

  loading.hidden = true
  form.hidden = false
  fitTitle()
  if (!existing) title.focus()
}

title.addEventListener('input', () => {
  // A title is one line; pasted line breaks become spaces.
  if (/[\r\n]/.test(title.value)) {
    title.value = title.value.replace(/\s*[\r\n]+\s*/g, ' ')
  }
  fitTitle()
  if (!slugEdited && !slug.readOnly) slug.value = slugify(title.value)
  updateProgress()
})
title.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return
  event.preventDefault()
  editor?.commands.focus('start')
})
new ResizeObserver(fitTitle).observe(title.parentElement!)
void document.fonts.ready.then(fitTitle)
slug.addEventListener('input', () => {
  slugEdited = slug.value !== ''
  updateProgress()
})
excerpt.addEventListener('input', updateProgress)
form.addEventListener('submit', (event) => {
  event.preventDefault()
  void save()
})
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    if (!form.hidden) void save()
  }
})
window.addEventListener('beforeunload', (event) => {
  if (isDirty()) event.preventDefault()
})
retry.addEventListener('click', load)

mountAdminShell({ onReady: load })
