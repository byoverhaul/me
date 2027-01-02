import { ADMIN_ROUTES, CMS_ENDPOINTS } from '../lib/constants'
import { adminFetch, byId, mountAdminShell } from './admin-shell'
import { animateList, slideMarker } from './motion'
import {
  isPostStatus,
  postActivity,
  STATUS_LABELS,
  type AdminPostSummary,
  type PostList,
  type PostStatus,
} from './posts/post-types'

const heading = byId('page-title')
const resumeLoading = byId('resume-loading')
const resumeContent = byId('resume-content')
const resumeError = byId('resume-error')
const resumeTitle = byId('resume-title')
const resumeExcerpt = byId('resume-excerpt')
const resumeLink = byId<HTMLAnchorElement>('resume-link')
const resumeDetail = byId('resume-detail')
const retry = byId<HTMLButtonElement>('posts-retry')
const posts = byId('posts')
const rows = byId('post-rows')
const rowTemplate = byId<HTMLTemplateElement>('post-row')
const empty = byId('posts-empty')
const filters = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-filter]'),
]
const liveTheme = byId('live-theme')
const liveThemeTitle = byId('live-theme-title')
const liveThemeDetail = byId('live-theme-detail')
const themePictures = [
  ...liveTheme.querySelectorAll<HTMLImageElement>('[data-live-theme]'),
]

let list: PostList | undefined
/** Kept between filters, so a post that stays in the list can move. */
let rowsById = new Map<number, Element>()
let filter: PostStatus | undefined = readFilter()

function readFilter() {
  const value = new URLSearchParams(location.search).get('status')
  return isPostStatus(value) ? value : undefined
}

function editUrl(post: AdminPostSummary) {
  return ADMIN_ROUTES.postEditById(post.id)
}

function showResume(panel: HTMLElement) {
  for (const element of [resumeLoading, resumeContent, resumeError]) {
    element.hidden = element !== panel
  }
}

/** Offers the draft edited last, or a new post when nothing is in progress. */
function renderResume(all: AdminPostSummary[]) {
  const draft = all
    .filter(({ status }) => status === 'draft')
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .at(0)

  if (draft) {
    heading.textContent = 'Pick up where you left off'
    resumeTitle.textContent = draft.title
    resumeExcerpt.textContent = draft.excerpt
    resumeLink.textContent = 'Continue writing'
    resumeLink.href = editUrl(draft)
    const words = draft.wordCount === 1 ? '1 word' : `${draft.wordCount} words`
    const { label } = postActivity(draft)
    resumeDetail.textContent = `${words}, ${label[0].toLowerCase()}${label.slice(1)}`
  } else {
    heading.textContent = 'Your posts'
    resumeTitle.textContent = all.length
      ? 'No drafts in progress'
      : 'Write your first post'
    resumeExcerpt.textContent =
      'A new post stays a draft that only you can see until you publish it.'
    resumeLink.textContent = 'Start a post'
    resumeLink.href = ADMIN_ROUTES.postEdit
    resumeDetail.textContent = ''
  }
  resumeExcerpt.hidden = !resumeExcerpt.textContent
  heading.removeAttribute('data-pending')
}

function postRow(post: AdminPostSummary) {
  const row = rowTemplate.content.firstElementChild!.cloneNode(true) as Element
  const activity = postActivity(post)
  const time = row.querySelector('time')!

  row.querySelector('a')!.href = editUrl(post)
  row.querySelector<HTMLElement>('.plate')!.dataset.status = post.status
  row.querySelector('.post-row-title')!.textContent = post.title
  row.querySelector('.post-row-status')!.textContent = STATUS_LABELS[post.status]
  time.dateTime = activity.iso
  time.textContent = activity.label
  return row
}

function renderPosts({ posts: all, counts }: PostList) {
  for (const button of filters) {
    const value = button.dataset.filter || undefined
    button.setAttribute('aria-pressed', String(value === filter))
    button.querySelector('span')!.textContent = String(
      isPostStatus(value) ? counts[value] : all.length,
    )
  }
  const visible = filter ? all.filter(({ status }) => status === filter) : all
  empty.textContent =
    filter && visible.length === 0
      ? `No ${STATUS_LABELS[filter].toLowerCase()} posts.`
      : ''
  posts.hidden = all.length === 0
  // Last, because it measures the rows where they end up.
  animateList(rows, () => {
    rows.replaceChildren(...visible.map(({ id }) => rowsById.get(id)!))
    rows.hidden = visible.length === 0
  })
}

async function loadPosts() {
  const restoreFocus = document.activeElement === retry
  showResume(resumeLoading)
  posts.hidden = true
  try {
    const response = await adminFetch(CMS_ENDPOINTS.adminPosts)
    if (!response.ok) throw new Error('Post list failed')
    list = (await response.json()) as PostList
    rowsById = new Map(list.posts.map((post) => [post.id, postRow(post)]))
    renderResume(list.posts)
    showResume(resumeContent)
    renderPosts(list)
    if (restoreFocus) resumeLink.focus()
  } catch {
    showResume(resumeError)
    if (restoreFocus) retry.focus()
  }
}

/** Shows what visitors see: the default theme when the saved one is unknown. */
async function loadLiveTheme() {
  try {
    const response = await adminFetch(CMS_ENDPOINTS.adminSiteTheme)
    if (!response.ok) throw new Error('Theme lookup failed')
    const { theme } = (await response.json()) as { theme: string | null }
    const find = (id?: string | null) =>
      themePictures.find((picture) => picture.dataset.liveTheme === id)
    const live = find(theme) ?? find(liveTheme.dataset.defaultTheme)!
    for (const picture of themePictures) {
      picture.hidden = picture !== live || !picture.getAttribute('src')
    }
    liveThemeTitle.textContent = `${live.dataset.name} is live`
    liveThemeDetail.textContent = 'What visitors see now'
  } catch {
    liveThemeDetail.textContent = 'Could not check which design is live.'
  } finally {
    liveTheme.removeAttribute('data-pending')
  }
}

for (const button of filters) {
  button.addEventListener('click', () => {
    const previous = filters.find(
      (other) => other.getAttribute('aria-pressed') === 'true',
    )
    const value = button.dataset.filter
    filter = isPostStatus(value) ? value : undefined
    const url = new URL(location.href)
    if (filter) url.searchParams.set('status', filter)
    else url.searchParams.delete('status')
    history.replaceState(null, '', url)
    if (list) renderPosts(list)
    if (previous) slideMarker(previous, button)
  })
}
retry.addEventListener('click', loadPosts)

mountAdminShell({
  onReady: async () => {
    await Promise.all([loadPosts(), loadLiveTheme()])
  },
})
