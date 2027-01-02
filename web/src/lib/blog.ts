import {
  BLOG_CACHE_CONTROL,
  BLOG_INDEX_PAGE_SIZE,
  BLOG_REQUEST_TIMEOUT_MS,
  BLOG_RETRY_AFTER_SECONDS,
  CMS_ENDPOINTS,
  DEFAULT_CMS_API_TARGET,
  HTTP_STATUS,
  NO_STORE_CACHE_CONTROL,
  PUBLIC_SECURITY_HEADERS,
  SLUG_MAX_LENGTH,
  SLUG_PATTERN,
  SOCIAL_CARD_MIME_TYPES,
} from './constants'
import { name, socialLinks } from './site'

/**
 * Server-side client for published posts. The blog server reaches the CMS over
 * the internal network; `CMS_API_TARGET` is read per request, at runtime.
 */
export interface BlogPostAssetMedia {
  src: string
  mimeType: string
  width: number
  height: number
}

export interface BlogPostCoverMedia extends BlogPostAssetMedia {
  alt: string
}

export interface BlogPostSummary {
  slug: string
  title: string
  excerpt: string
  publishedAt: string
  updatedAt: string
  readingMinutes: number
  coverImage?: BlogPostCoverMedia | null
  ogImage?: BlogPostAssetMedia | null
}

export interface BlogPost extends BlogPostSummary {
  /** Server-rendered from validated editor JSON by the CMS. */
  html: string
}

export interface BlogListOptions {
  limit?: number
  offset?: number
}

export interface BlogPostPage {
  posts: BlogPostSummary[]
  total: number
  page: number
  totalPages: number
  hasPrev: boolean
  hasNext: boolean
}

/** The CMS could not be reached or answered with an error. */
export class BlogUnavailable extends Error {}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

interface BlogResponseTarget {
  status: number
  headers: Headers
}

/** Dates read in the author's zone, so a post never shifts a day. */
const TIME_ZONE = 'Asia/Jakarta'

export function isPostSlug(value: string | undefined): value is string {
  return Boolean(
    value && value.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(value),
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAssetMedia(value: unknown): value is BlogPostAssetMedia {
  return (
    isRecord(value) &&
    typeof value.src === 'string' &&
    typeof value.mimeType === 'string' &&
    typeof value.width === 'number' &&
    typeof value.height === 'number'
  )
}

function isCoverMedia(value: unknown): value is BlogPostCoverMedia {
  return isAssetMedia(value) && typeof (value as { alt?: unknown }).alt === 'string'
}

function isBlogPostSummary(value: unknown): value is BlogPostSummary {
  if (!isRecord(value)) return false
  if (
    typeof value.slug !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.excerpt !== 'string' ||
    typeof value.publishedAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    typeof value.readingMinutes !== 'number'
  ) {
    return false
  }
  if (
    value.coverImage !== undefined &&
    value.coverImage !== null &&
    !isCoverMedia(value.coverImage)
  ) {
    return false
  }
  if (
    value.ogImage !== undefined &&
    value.ogImage !== null &&
    !isAssetMedia(value.ogImage)
  ) {
    return false
  }
  return true
}

function isBlogPost(value: unknown): value is BlogPost {
  return isBlogPostSummary(value) && typeof (value as { html?: unknown }).html === 'string'
}

function apiUrl(path: string) {
  const base = process.env.CMS_API_TARGET ?? DEFAULT_CMS_API_TARGET
  return new URL(path, base).href
}

async function request(path: string, fetchImpl: Fetch) {
  const url = apiUrl(path)
  try {
    return await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(BLOG_REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    throw new BlogUnavailable('The CMS did not respond.', { cause: error })
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch (error) {
    throw new BlogUnavailable('The CMS returned an invalid response.', {
      cause: error,
    })
  }
}

function postsListPath(options?: BlogListOptions) {
  if (!options || (options.limit === undefined && options.offset === undefined)) {
    return CMS_ENDPOINTS.publicPosts
  }
  const params = new URLSearchParams()
  if (options.limit !== undefined) params.set('limit', String(options.limit))
  if (options.offset !== undefined) params.set('offset', String(options.offset))
  return `${CMS_ENDPOINTS.publicPosts}?${params}`
}

async function fetchPostsEnvelope(
  options: BlogListOptions | undefined,
  fetchImpl: Fetch,
): Promise<{ posts: BlogPostSummary[]; total: number }> {
  const response = await request(postsListPath(options), fetchImpl)
  if (!response.ok) throw new BlogUnavailable(`CMS answered ${response.status}.`)
  const body = await readJson(response)
  if (
    !isRecord(body) ||
    !Array.isArray(body.posts) ||
    !body.posts.every(isBlogPostSummary)
  ) {
    throw new BlogUnavailable('The CMS returned a malformed post list.')
  }
  const total =
    typeof body.total === 'number' &&
    Number.isSafeInteger(body.total) &&
    body.total >= body.posts.length
      ? body.total
      : body.posts.length
  return { posts: body.posts, total }
}

export async function listPosts(
  fetchImpl: Fetch = fetch,
  options?: BlogListOptions,
) {
  const { posts } = await fetchPostsEnvelope(options, fetchImpl)
  return posts
}

export function parsePageNumber(value: string | null | undefined): number {
  if (!value || !/^[1-9]\d*$/.test(value)) return 1
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : 1
}

export function blogPageHref(basePath: string, page: number) {
  return page <= 1 ? basePath : `${basePath}?page=${page}`
}

export async function listPostsPage(
  options: { page?: number; pageSize?: number } = {},
  fetchImpl: Fetch = fetch,
): Promise<BlogPostPage> {
  const page = Math.max(1, Math.trunc(options.page ?? 1))
  const pageSize = Math.max(1, Math.trunc(options.pageSize ?? BLOG_INDEX_PAGE_SIZE))
  const offset = (page - 1) * pageSize
  const { posts, total } = await fetchPostsEnvelope(
    { limit: pageSize, offset },
    fetchImpl,
  )
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return {
    posts,
    total,
    page,
    totalPages,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  }
}

/** The published post with this slug, or undefined when there is none. */
export async function getPost(slug: string, fetchImpl: Fetch = fetch) {
  if (!isPostSlug(slug)) return undefined
  const response = await request(CMS_ENDPOINTS.publicPost(slug), fetchImpl)
  if (response.status === HTTP_STATUS.notFound) return undefined
  if (!response.ok) throw new BlogUnavailable(`CMS answered ${response.status}.`)
  const body = await readJson(response)
  if (!isBlogPost(body)) {
    throw new BlogUnavailable('The CMS returned a malformed post.')
  }
  return body
}

function applyPublicSecurityHeaders(response: BlogResponseTarget) {
  for (const [header, value] of Object.entries(PUBLIC_SECURITY_HEADERS)) {
    response.headers.set(header, value)
  }
}

/** Loads the public blog index and applies standard cache/unavailable headers. */
export async function loadBlogIndex(
  response: BlogResponseTarget,
  fetchImpl: Fetch = fetch,
): Promise<BlogPostSummary[] | undefined> {
  applyPublicSecurityHeaders(response)
  try {
    const posts = await listPosts(fetchImpl)
    response.headers.set('Cache-Control', BLOG_CACHE_CONTROL)
    return posts
  } catch (error) {
    if (!(error instanceof BlogUnavailable)) throw error
    response.status = HTTP_STATUS.serviceUnavailable
    response.headers.set('Cache-Control', NO_STORE_CACHE_CONTROL)
    response.headers.set('Retry-After', BLOG_RETRY_AFTER_SECONDS)
    return undefined
  }
}

/** Loads one paginated page of the public blog index and sets standard headers. */
export async function loadBlogIndexPage(
  url: URL,
  response: BlogResponseTarget,
  fetchImpl: Fetch = fetch,
  pageSize = BLOG_INDEX_PAGE_SIZE,
): Promise<BlogPostPage | undefined> {
  applyPublicSecurityHeaders(response)
  try {
    const page = parsePageNumber(url.searchParams.get('page'))
    const result = await listPostsPage({ page, pageSize }, fetchImpl)
    response.headers.set('Cache-Control', BLOG_CACHE_CONTROL)
    return result
  } catch (error) {
    if (!(error instanceof BlogUnavailable)) throw error
    response.status = HTTP_STATUS.serviceUnavailable
    response.headers.set('Cache-Control', NO_STORE_CACHE_CONTROL)
    response.headers.set('Retry-After', BLOG_RETRY_AFTER_SECONDS)
    return undefined
  }
}

/** Loads one public post and applies standard cache, 404, or 503 headers. */
export async function loadBlogPost(
  slug: string,
  response: BlogResponseTarget,
  fetchImpl: Fetch = fetch,
): Promise<{ post: BlogPost | undefined; unavailable: boolean }> {
  applyPublicSecurityHeaders(response)
  let post: BlogPost | undefined
  let unavailable = false
  try {
    post = await getPost(slug, fetchImpl)
  } catch (error) {
    if (!(error instanceof BlogUnavailable)) throw error
    unavailable = true
  }

  if (post) {
    response.headers.set('Cache-Control', BLOG_CACHE_CONTROL)
  } else {
    response.status = unavailable
      ? HTTP_STATUS.serviceUnavailable
      : HTTP_STATUS.notFound
    response.headers.set('Cache-Control', NO_STORE_CACHE_CONTROL)
    if (unavailable) {
      response.headers.set('Retry-After', BLOG_RETRY_AFTER_SECONDS)
    }
  }
  return { post, unavailable }
}

/** Builds schema.org BlogPosting JSON-LD for a rendered post page. */
export function buildBlogPostingJsonLd(
  post: BlogPost,
  publishing: { absoluteUrl(path: string): string },
  socialImage = postSocialImage(post),
) {
  const jsonLdImage = socialImage?.image ?? post.coverImage?.src
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    url: publishing.absoluteUrl(`blog/${post.slug}/`),
    ...(jsonLdImage && { image: publishing.absoluteUrl(jsonLdImage) }),
    author: { '@type': 'Person', name, url: socialLinks.github },
  }
}

const isoDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const longDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** `2026-11-21`, for the `ls -lt` style listing. */
export function formatListDate(iso: string) {
  return isoDate.format(new Date(iso))
}

/** `21 November 2026`, for article bylines. */
export function formatLongDate(iso: string) {
  return longDate.format(new Date(iso))
}

export function formatReadingTime(minutes: number) {
  return `${minutes} min read`
}

/**
 * Picks the raster social card for Open Graph / Twitter tags: explicit OG card
 * first, then a PNG/JPEG cover image, otherwise undefined (site default card).
 */
export function postSocialImage(post: BlogPostSummary | undefined) {
  if (!post) return undefined
  if (post.ogImage) {
    return {
      image: post.ogImage.src,
      imageAlt: post.title,
      imageType: post.ogImage.mimeType,
      imageWidth: post.ogImage.width,
      imageHeight: post.ogImage.height,
    }
  }
  if (
    post.coverImage &&
    SOCIAL_CARD_MIME_TYPES.includes(post.coverImage.mimeType)
  ) {
    return {
      image: post.coverImage.src,
      imageAlt: post.coverImage.alt || post.title,
      imageType: post.coverImage.mimeType,
      imageWidth: post.coverImage.width,
      imageHeight: post.coverImage.height,
    }
  }
  return undefined
}
