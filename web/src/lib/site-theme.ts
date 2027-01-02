import { DEFAULT_SITE_THEME, SITE_THEMES } from '../themes'
import {
  CMS_ENDPOINTS,
  DEFAULT_CMS_API_TARGET,
  LIVE_THEME_CACHE_MS,
  LIVE_THEME_TIMEOUT_MS,
} from './constants'

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

/** Where a theme's own copy of the site lives, whichever theme is live. */
export function themePath(id: string, path = '/') {
  return `/themes/${id}${path}`
}

/**
 * The address a page is published at, without the `/themes/<id>` prefix that
 * serving or previewing a theme adds. Themes use it instead of
 * `Astro.url.pathname` for canonical links and navigation state.
 */
export function publishedPathname(pathname: string) {
  return pathname.replace(/^\/themes\/[^/]+(?=\/|$)/, '') || '/'
}

/**
 * Reads the live theme from the CMS, at most once per `LIVE_THEME_CACHE_MS`
 * (matching nginx's 5s cache in `web/docker/nginx/me.conf`). Concurrent callers
 * share a single in-flight refresh, and while the CMS is unreachable the last
 * known theme stays so an outage never changes the design.
 */
export function createLiveSiteTheme(
  themes: readonly string[] = SITE_THEMES.map(({ id }) => id),
  fetchImpl: Fetch = fetch,
) {
  let live = DEFAULT_SITE_THEME
  let expires = 0
  let pending: Promise<string> | undefined

  return function liveSiteTheme() {
    if (Date.now() < expires) return Promise.resolve(live)
    if (pending) return pending

    const refresh = (async () => {
      try {
        const base = process.env.CMS_API_TARGET ?? DEFAULT_CMS_API_TARGET
        const response = await fetchImpl(
          new URL(CMS_ENDPOINTS.publicSiteTheme, base).href,
          { signal: AbortSignal.timeout(LIVE_THEME_TIMEOUT_MS) },
        )
        if (!response.ok) throw new Error(`CMS answered ${response.status}.`)
        const body: unknown = await response.json()
        const theme =
          typeof body === 'object' && body !== null && 'theme' in body
            ? (body as { theme: unknown }).theme
            : null
        live =
          typeof theme === 'string' && themes.includes(theme)
            ? theme
            : DEFAULT_SITE_THEME
      } catch {
        // Keep the last known theme.
      }
      expires = Date.now() + LIVE_THEME_CACHE_MS
      return live
    })().finally(() => {
      pending = undefined
    })

    pending = refresh
    return refresh
  }
}
