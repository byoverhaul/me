/** Shared constants, defaults, and API contracts for the web app. */

export const DEFAULT_CMS_API_TARGET = 'http://127.0.0.1:3000'

export const CMS_ENDPOINTS = {
  publicPosts: '/api/posts',
  publicPost: (slug: string) => `/api/posts/${slug}`,
  publicSiteTheme: '/api/site-theme',
  githubContributions: '/api/github/contributions',
  adminSession: '/admin/session',
  adminLogout: '/admin/logout',
  adminAuthGithub: '/admin/auth/github',
  adminPosts: '/admin/api/posts',
  adminPost: (id: number) => `/admin/api/posts/${id}`,
  adminPostStatus: (id: number) => `/admin/api/posts/${id}/status`,
  adminSiteTheme: '/admin/api/site-theme',
  adminAssets: '/admin/api/assets',
  adminAssetStatus: '/admin/api/assets/status',
  adminAsset: (id: string) => `/admin/api/assets/${encodeURIComponent(id)}`,
} as const

export const ADMIN_ROUTES = {
  login: '/admin/login/',
  postEdit: '/admin/posts/edit/',
  postEditById: (id: number) => `/admin/posts/edit/?id=${id}`,
} as const

export const STORAGE_KEYS = {
  theme: 'theme',
  motion: 'motion',
  adminOwner: 'admin-owner',
  adminColorMode: 'admin-color-mode',
} as const

/** Cache and retry headers for on-demand blog pages. */
export const BLOG_CACHE_CONTROL = 'public, max-age=60'
export const NO_STORE_CACHE_CONTROL = 'no-store'
export const BLOG_RETRY_AFTER_SECONDS = '60'

/**
 * Security headers for public pages served directly by the Astro blog server
 * (mirrors `web/docker/nginx/me.conf`).
 */
export const PUBLIC_CONTENT_SECURITY_POLICY =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://storage.byoverhaul.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'"

export const PUBLIC_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': PUBLIC_CONTENT_SECURITY_POLICY,
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
}

/** HTTP status codes checked by web clients and SSR routes. */
export const HTTP_STATUS = {
  noContent: 204,
  unauthorized: 401,
  notFound: 404,
  serviceUnavailable: 503,
} as const

/** Network timeouts and cache lifetimes in milliseconds. */
export const BLOG_REQUEST_TIMEOUT_MS = 5_000
export const LIVE_THEME_CACHE_MS = 5_000
export const LIVE_THEME_TIMEOUT_MS = 1_000
export const GITHUB_ACTIVITY_TIMEOUT_MS = 10_000
export const ADMIN_SESSION_TIMEOUT_MS = 8_000
export const ADMIN_FETCH_TIMEOUT_MS = 10_000
export const UPLOAD_TIMEOUT_MS = 30_000
export const MODE_IMAGE_READY_TIMEOUT_MS = 1_200
export const COPY_FEEDBACK_DURATION_MS = 4_000

/** Blog post schema limits and reading-time rate (mirrors CMS validation). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const SLUG_MAX_LENGTH = 80
export const TITLE_MAX_LENGTH = 200
export const EXCERPT_MAX_LENGTH = 300
export const ALT_MAX_LENGTH = 300
export const CAPTION_MAX_LENGTH = 300
export const WORDS_PER_MINUTE = 220
export const SOCIAL_CARD_MIME_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
]

/** Pagination page sizes for public blog and admin post lists. */
export const BLOG_INDEX_PAGE_SIZE = 20
export const ADMIN_POSTS_PAGE_SIZE = 50

/** GitHub contribution calendar bounds (52 full weeks plus partial week). */
export const MIN_CALENDAR_DAYS = 365
export const MAX_CALENDAR_DAYS = 373
export const MAX_CONTRIBUTION_LEVEL = 4
