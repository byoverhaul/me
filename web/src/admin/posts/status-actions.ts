import { adminFetch, byId } from '../admin-shell'
import {
  errorMessage,
  formatDateTime,
  type AdminPost,
  type PostStatus,
} from './post-types'

export interface StatusActionHost {
  /** The saved post, or undefined before the first save. */
  current(): AdminPost | undefined
  /** Saves pending edits first; resolves to undefined if saving failed. */
  saveIfNeeded(): Promise<AdminPost | undefined>
  /** Runs one request at a time, showing `label` in the status line. */
  exclusive<T>(label: string, task: () => Promise<T>): Promise<T | undefined>
  apply(post: AdminPost): void
  showError(message: string): void
  /** Called after a delete, before leaving the page. */
  discard(): void
}

interface Action {
  label: string
  /** Status-line text while the request runs. */
  progress: string
  /** Confirmation once it lands; the action's own name in the past tense. */
  done: (post: AdminPost) => string
}

function actionFor(from: PostStatus, to: PostStatus): Action {
  switch (to) {
    case 'published':
      return from === 'archived'
        ? { label: 'Restore to blog', progress: 'Restoring…', done: () => 'Restored to the blog.' }
        : { label: 'Publish now', progress: 'Publishing…', done: () => 'Published.' }
    case 'scheduled':
      return {
        label: 'Schedule…',
        progress: 'Scheduling…',
        done: (post) => `Scheduled for ${formatDateTime(post.publishedAt!)}.`,
      }
    case 'draft':
      return from === 'scheduled'
        ? { label: 'Cancel schedule', progress: 'Cancelling…', done: () => 'Schedule cancelled. The post is a draft again.' }
        : from === 'archived'
          ? { label: 'Move to drafts', progress: 'Moving…', done: () => 'Moved to drafts.' }
          : { label: 'Unpublish', progress: 'Unpublishing…', done: () => 'Unpublished. The post is a draft again.' }
    case 'archived':
      return { label: 'Archive', progress: 'Archiving…', done: () => 'Archived.' }
  }
}

/** `datetime-local` value for a date, in the browser's time zone. */
function localInputValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function mountStatusActions(host: StatusActionHost) {
  const container = byId('post-status-actions')
  const save = byId<HTMLButtonElement>('post-save')
  const notice = byId('post-action-notice')
  const scheduleForm = byId('schedule-form')
  const scheduleAt = byId<HTMLInputElement>('schedule-at')
  const scheduleZone = byId('schedule-zone')
  const scheduleError = byId('schedule-error')
  const scheduleConfirm = byId<HTMLButtonElement>('schedule-confirm')
  const scheduleCancel = byId<HTMLButtonElement>('schedule-cancel')
  const deleteButton = byId<HTMLButtonElement>('post-delete')
  const deleteDialog = byId<HTMLDialogElement>('delete-dialog')
  const deleteTitle = byId('delete-post-title')
  const deleteConfirm = byId<HTMLButtonElement>('delete-confirm')
  const deleteCancel = byId<HTMLButtonElement>('delete-cancel')
  let scheduleTrigger: HTMLButtonElement | undefined

  scheduleZone.textContent = `Your time zone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`

  async function changeStatus(to: PostStatus, publishAt?: string) {
    notice.textContent = ''
    host.showError('')
    const saved = await host.saveIfNeeded()
    if (!saved) return
    const action = actionFor(saved.status, to)
    let changed = false
    await host.exclusive(action.progress, async () => {
      try {
        const response = await adminFetch(`/admin/api/posts/${saved.id}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: to, publishAt, updatedAt: saved.updatedAt }),
        })
        if (!response.ok) {
          host.showError(await errorMessage(response, 'Could not change the status. Try again.'))
          return
        }
        const updated = (await response.json()) as AdminPost
        closeSchedule()
        host.apply(updated)
        notice.textContent = action.done(updated)
        changed = true
      } catch {
        host.showError('Could not reach the CMS. Check your connection and try again.')
      }
    })
    // The control that was used is gone, so keep the keyboard in the bar.
    const focused = document.activeElement
    if (changed && (focused === document.body || scheduleForm.contains(focused))) {
      save.focus()
    }
  }

  function closeSchedule() {
    scheduleForm.hidden = true
    scheduleError.hidden = true
    scheduleTrigger?.setAttribute('aria-expanded', 'false')
  }

  function openSchedule(trigger: HTMLButtonElement) {
    scheduleTrigger = trigger
    const soon = new Date(Date.now() + 60 * 60_000)
    soon.setMinutes(0, 0, 0)
    scheduleAt.min = localInputValue(new Date())
    scheduleAt.value ||= localInputValue(soon)
    scheduleForm.hidden = false
    trigger.setAttribute('aria-expanded', 'true')
    scheduleAt.focus()
  }

  scheduleConfirm.addEventListener('click', () => {
    const when = scheduleAt.value ? new Date(scheduleAt.value) : undefined
    if (!when || Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      scheduleError.textContent = 'Choose a publish time in the future.'
      scheduleError.hidden = false
      scheduleAt.focus()
      return
    }
    scheduleError.hidden = true
    void changeStatus('scheduled', when.toISOString())
  })
  function cancelSchedule() {
    closeSchedule()
    scheduleTrigger?.focus()
  }
  scheduleCancel.addEventListener('click', cancelSchedule)
  scheduleForm.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') cancelSchedule()
    // Enter would otherwise submit the post form and save instead.
    if (event.key === 'Enter' && event.target === scheduleAt) {
      event.preventDefault()
      scheduleConfirm.click()
    }
  })

  deleteButton.addEventListener('click', () => {
    deleteTitle.textContent = host.current()?.title ?? ''
    deleteDialog.showModal()
  })

  deleteCancel.addEventListener('click', () => deleteDialog.close())
  deleteConfirm.addEventListener('click', async () => {
    const post = host.current()
    if (!post) return
    deleteDialog.close()
    await host.exclusive('Deleting…', async () => {
      try {
        const query = new URLSearchParams({ updatedAt: post.updatedAt })
        const response = await adminFetch(`/admin/api/posts/${post.id}?${query}`, {
          method: 'DELETE',
        })
        if (!response.ok) {
          host.showError(await errorMessage(response, 'Could not delete the post. Try again.'))
          return
        }
        host.discard()
        location.replace('/admin/')
      } catch {
        host.showError('Could not reach the CMS. Check your connection and try again.')
      }
    })
  })

  function button(label: string, onClick: () => void, className = '') {
    const element = document.createElement('button')
    element.type = 'button'
    element.textContent = label
    if (className) element.className = className
    element.addEventListener('click', onClick)
    return element
  }

  /**
   * Shows the actions the post's current status allows. Publishing leads for a
   * draft; for any other post, saving its changes does. The main action is
   * always last.
   */
  function render() {
    const post = host.current()
    // A new post can be published or scheduled; it saves first.
    const status = post?.status ?? 'draft'
    const isDraft = status === 'draft'
    const next = (post?.nextStatuses ?? ['published', 'scheduled']).toSorted(
      (a, b) => Number(a === 'published') - Number(b === 'published'),
    )
    container.replaceChildren(
      ...next.map((to) => {
        const { label } = actionFor(status, to)
        if (to === 'scheduled') {
          const trigger = button(label, () =>
            scheduleForm.hidden ? openSchedule(trigger) : cancelSchedule(),
          )
          trigger.setAttribute('aria-expanded', 'false')
          trigger.setAttribute('aria-controls', scheduleForm.id)
          return trigger
        }
        return button(
          label,
          () => void changeStatus(to),
          isDraft ? 'btn-primary' : '',
        )
      }),
    )
    if (isDraft) save.after(container)
    else save.before(container)
    save.classList.toggle('btn-primary', !isDraft)
    deleteButton.hidden = !post?.deletable
    closeSchedule()
  }

  render()
  return { render }
}
