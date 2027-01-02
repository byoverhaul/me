import {
  ADMIN_POSTS_PAGE_SIZE,
  ADMIN_ROUTES,
  CMS_ENDPOINTS,
} from '../lib/constants'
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
const moreWrap = byId('posts-more-wrap')
const moreButton = byId<HTMLButtonElement>('posts-more')
const filters = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-filter]'),
]
const liveTheme = byId('live-theme')
const liveThemeTitle = byId('live-theme-title')
const liveThemeDetail = byId('live-theme-detail')
const themePictures = [
  ...liveTheme.querySelectorAll<HTMLImageElement>('[data-live-theme]'),
]

let loadedPosts: AdminPostSummary[] = []
let counts: PostList['counts'] | undefined
/** Kept across filters and pages so rows that stay visible can animate cleanly. */
const rowsById = new Map<number, Element>()
let filter: PostStatus | undefined = readFilter()
let loadingMore = false
let requestSerial = 0

function readFilter() {
  const value = new URLSearchParams(location.search).get('status')
  return isPostStatus(value) ? value : undefined
}

function editUrl(post: AdminPostSummary) {
  return ADMIN_ROUTES.postEditById(post.id)
}

function totalPosts(currentCounts: PostList['counts']) {
  return Object.values(currentCounts).reduce((sum, count) => sum + count, 0)
}

function matchingTotal(currentCounts: PostList['counts']) {
  return filter ? currentCounts[filter] : totalPosts(currentCounts)
}

function postsQuery(
  status: PostStatus | undefined,
  offset: number,
  limit = ADMIN_POSTS_PAGE_SIZE,
) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  })
  if (status) params.set('status', status)
  return `${CMS_ENDPOINTS.adminPosts}?${params}`
}

function showResume(panel: HTMLElement) {
  for (const element of [resumeLoading, resumeContent, resumeError]) {
    element.hidden = element !== panel
  }
}

/** Offers the draft edited last, or a new post when nothing is in progress. */
function renderResume(latestDraft: AdminPostSummary | undefined, total: number) {
  if (latestDraft) {
    heading.textContent = 'Pick up where you left off'
    resumeTitle.textContent = latestDraft.title
    resumeExcerpt.textContent = latestDraft.excerpt
    resumeLink.textContent = 'Continue writing'
    resumeLink.href = editUrl(latestDraft)
    const words =
      latestDraft.wordCount === 1 ? '1 word' : `${latestDraft.wordCount} words`
    const { label } = postActivity(latestDraft)
    resumeDetail.textContent = `${words}, ${label[0].toLowerCase()}${label.slice(1)}`
  } else {
    heading.textContent = 'Your posts'
    resumeTitle.textContent = total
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

function renderPosts() {
  if (!counts) return
  const allCount = totalPosts(counts)
  const visibleTotal = matchingTotal(counts)
  for (const button of filters) {
    const value = button.dataset.filter || undefined
    button.setAttribute('aria-pressed', String(value === filter))
    button.querySelector('span')!.textContent = String(
      isPostStatus(value) ? counts[value] : allCount,
    )
  }
  empty.textContent =
    filter && loadedPosts.length === 0
      ? `No ${STATUS_LABELS[filter].toLowerCase()} posts.`
      : ''
  posts.hidden = allCount === 0
  moreWrap.hidden = loadedPosts.length >= visibleTotal
  // Last, because it measures the rows where they end up.
  animateList(rows, () => {
    rows.replaceChildren(...loadedPosts.map(({ id }) => rowsById.get(id)!))
    rows.hidden = loadedPosts.length === 0
  })
}

async function fetchPage(
  status: PostStatus | undefined,
  offset: number,
  limit = ADMIN_POSTS_PAGE_SIZE,
) {
  const response = await adminFetch(postsQuery(status, offset, limit))
  if (!response.ok) throw new Error('Post list failed')
  return (await response.json()) as PostList
}

async function loadPosts(initial = true) {
  const serial = ++requestSerial
  const restoreFocus = initial && document.activeElement === retry
  if (initial) {
    showResume(resumeLoading)
    posts.hidden = true
  }
  try {
    const [page, draftPage] = await Promise.all([
      fetchPage(filter, 0),
      initial ? fetchPage('draft', 0, 1) : Promise.resolve(undefined),
    ])
    if (serial !== requestSerial) return
    counts = page.counts
    loadedPosts = page.posts
    for (const post of page.posts) {
      rowsById.set(post.id, postRow(post))
    }
    if (initial) {
      const latestDraft = draftPage?.posts[0]
      renderResume(latestDraft, totalPosts(page.counts))
      showResume(resumeContent)
    }
    renderPosts()
    if (restoreFocus) resumeLink.focus()
  } catch {
    if (serial !== requestSerial) return
    if (initial) {
      showResume(resumeError)
      if (restoreFocus) retry.focus()
    }
  }
}

async function loadMorePosts() {
  if (loadingMore || !counts) return
  const serial = requestSerial
  loadingMore = true
  moreButton.disabled = true
  moreButton.textContent = 'Loading…'
  try {
    const page = await fetchPage(filter, loadedPosts.length)
    if (serial !== requestSerial) return
    counts = page.counts
    for (const post of page.posts) {
      if (!rowsById.has(post.id)) {
        rowsById.set(post.id, postRow(post))
      }
      loadedPosts.push(post)
    }
    renderPosts()
  } catch {
    // Keep existing rows visible so the owner can retry.
  } finally {
    loadingMore = false
    moreButton.disabled = false
    moreButton.textContent = 'Show more posts'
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
    if (previous) slideMarker(previous, button)
    void loadPosts(false)
  })
}
retry.addEventListener('click', () => void loadPosts(true))
moreButton.addEventListener('click', () => void loadMorePosts())

mountAdminShell({
  onReady: async () => {
    await Promise.all([loadPosts(true), loadLiveTheme()])
  },
})
