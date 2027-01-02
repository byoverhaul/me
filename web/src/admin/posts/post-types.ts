export const POST_STATUSES = [
  'draft',
  'scheduled',
  'published',
  'archived',
] as const

export type PostStatus = (typeof POST_STATUSES)[number]

export const STATUS_LABELS: Record<PostStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  published: 'Published',
  archived: 'Archived',
}

export type AssetMimeType =
  | 'image/svg+xml'
  | 'image/webp'
  | 'image/png'
  | 'image/jpeg'

export interface UploadedAsset {
  id: string
  src: string
  mimeType: AssetMimeType
  byteSize: number
  width: number
  height: number
}

export interface AssetStorageStatus {
  enabled: boolean
  acceptedMimeTypes: AssetMimeType[]
  maxBytes: Record<AssetMimeType, number>
}

export interface PostAssetMedia {
  id: string
  src: string
  mimeType: AssetMimeType
  width: number
  height: number
}

export interface PostCoverMedia extends PostAssetMedia {
  alt: string
}

export interface AdminPostSummary {
  id: number
  slug: string
  title: string
  excerpt: string
  wordCount: number
  readingMinutes: number
  status: PostStatus
  publishedAt: string | null
  slugLocked: boolean
  nextStatuses: PostStatus[]
  deletable: boolean
  coverImage: PostCoverMedia | null
  ogImage: PostAssetMedia | null
  createdAt: string
  updatedAt: string
}

export interface AdminPost extends AdminPostSummary {
  content: Record<string, unknown>
}

export interface PostList {
  posts: AdminPostSummary[]
  counts: Record<PostStatus, number>
}

export function isPostStatus(value: unknown): value is PostStatus {
  return POST_STATUSES.includes(value as PostStatus)
}

const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

export function formatDateTime(iso: string) {
  return dateTime.format(new Date(iso))
}

/** "today, 08:40", or a date with the year only when it is not this year. */
function relativeDateTime(iso: string, now: Date) {
  const date = new Date(iso)
  const time = date.toLocaleTimeString(undefined, { timeStyle: 'short' })
  if (date.toDateString() === now.toDateString()) return `today, ${time}`
  const day = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  })
  return `${day}, ${time}`
}

/** The one date that matters for a post in its current status. */
export function postActivity(post: AdminPostSummary, now = new Date()) {
  const [verb, iso] =
    post.status === 'scheduled' && post.publishedAt
      ? ['Goes live', post.publishedAt]
      : post.status === 'published' && post.publishedAt
        ? ['Published', post.publishedAt]
        : [post.status === 'archived' ? 'Updated' : 'Edited', post.updatedAt]
  return { iso, label: `${verb} ${relativeDateTime(iso, now)}` }
}

/** Reads the `message` from a Nest error response, if there is one. */
export async function errorMessage(response: Response, fallback: string) {
  try {
    const body: { message?: unknown } = await response.json()
    if (typeof body.message === 'string') return body.message
  } catch {
    // Not JSON; use the fallback.
  }
  return fallback
}
