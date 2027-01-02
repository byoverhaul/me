/** Shared runtime constants and defaults for the CMS API. */

export const DEFAULT_API_HOST = '127.0.0.1'
export const DEFAULT_API_PORT = 3000
const MIN_PORT = 1
const MAX_PORT = 65_535

/** Parses and validates a TCP listen port, falling back to `DEFAULT_API_PORT`. */
export function parseListenPort(value: string | undefined): number {
  const trimmed = value?.trim()
  if (!trimmed) return DEFAULT_API_PORT
  const port = Number(trimmed)
  if (!/^\d+$/.test(trimmed) || port < MIN_PORT || port > MAX_PORT) {
    throw new Error(
      `PORT must be an integer between ${MIN_PORT} and ${MAX_PORT}.`,
    )
  }
  return port
}

export const DEFAULT_DATABASE_PATH = 'data/cms.sqlite'
export const SQLITE_BUSY_TIMEOUT_MS = 5_000

/** HTTP header names and standard policy values. */
export const HEADER_CACHE_CONTROL = 'Cache-Control'
export const HEADER_CONTENT_TYPE = 'Content-Type'
export const HEADER_X_CONTENT_TYPE_OPTIONS = 'X-Content-Type-Options'
export const HEADER_REFERRER_POLICY = 'Referrer-Policy'
export const HEADER_X_ROBOTS_TAG = 'X-Robots-Tag'
export const HEADER_X_SITE_THEME = 'X-Site-Theme'
export const HEADER_WWW_AUTHENTICATE = 'WWW-Authenticate'

export const CACHE_CONTROL_NO_STORE = 'no-store'
export const CACHE_CONTROL_EVENT_STREAM = 'no-store, no-transform'
export const NOSNIFF = 'nosniff'
export const NOINDEX = 'noindex'
export const REFERRER_POLICY_SAME_ORIGIN = 'same-origin'
export const REFERRER_POLICY_NO_REFERRER = 'no-referrer'
export const CONTENT_TYPE_JSON = 'application/json'
export const CONTENT_TYPE_EVENT_STREAM = 'text/event-stream'

/** Shared API and admin routes. */
export const ADMIN_BASE_PATH = '/admin'
export const ADMIN_HOME_PATH = '/admin/'
export const ADMIN_LOGIN_PATH = '/admin/login/'
export const ADMIN_POST_EDIT_PATH = '/admin/posts/edit/'
export const ADMIN_AUTH_CALLBACK_PATH = '/admin/auth/github/callback'
export const HEALTH_ROUTE = 'healthz'
export const MCP_ROUTE = 'mcp'
export const PUBLIC_POSTS_ROUTE = 'api/posts'
export const PUBLIC_ASSETS_ROUTE = 'api/assets'
export const PUBLIC_SITE_THEME_ROUTE = 'api/site-theme'
export const ADMIN_SITE_THEME_ROUTE = 'admin/api/site-theme'
export const GITHUB_CONTRIBUTIONS_ROUTE = 'api/github/contributions'

/** Shared validation patterns and bounds. */
export const KEBAB_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const CONTROL_OR_SPACE_PATTERN = /[\s\p{Cc}]/u
export const STORAGE_PREFIX_MAX_LENGTH = 64

/** Session and OAuth bounds. 32 random bytes base64url-encode to 43 characters. */
export const SESSION_TOKEN_BYTES = 32
export const SESSION_TOKEN_PATTERN = /^[\w-]{43}$/
export const MAX_PENDING_OAUTH_FLOWS = 1024
export const MAX_ACTIVE_SESSIONS = 32
export const MAX_OAUTH_CODE_LENGTH = 1024
export const BEARER_TOKEN_PATTERN = /^Bearer ([^\s]+)$/i

/** GitHub API integration constants. */
export const GITHUB_OAUTH_AUTHORIZE_URL =
  'https://github.com/login/oauth/authorize'
export const GITHUB_OAUTH_TOKEN_URL =
  'https://github.com/login/oauth/access_token'
export const GITHUB_API_USER_URL = 'https://api.github.com/user'
export const GITHUB_API_GRAPHQL_URL = 'https://api.github.com/graphql'
export const GITHUB_API_ACCEPT = 'application/vnd.github+json'
export const GITHUB_API_VERSION = '2026-03-10'
export const GITHUB_REQUEST_TIMEOUT_MS = 8_000
export const GITHUB_LOGIN_PATTERN = /^[a-z\d-]{1,39}$/i

/** GitHub contribution calendar day bounds (52 full weeks plus partial week). */
export const MIN_CALENDAR_DAYS = 365
export const MAX_CALENDAR_DAYS = 373

/** JSON-RPC 2.0 protocol error codes used by the MCP endpoint. */
export const JSON_RPC_INVALID_REQUEST = -32600
export const JSON_RPC_PARSE_ERROR = -32700

/** Pagination bounds shared by public, admin, and MCP post list endpoints. */
export const POSTS_PAGE_MIN_LIMIT = 1
export const POSTS_PAGE_DEFAULT_LIMIT = 50
export const POSTS_PAGE_MAX_LIMIT = 100
