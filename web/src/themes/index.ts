/**
 * Every design the site can wear. A theme is a folder here named after its
 * `id`, holding Home, BlogIndex, BlogPost, and NotFound pages plus its own
 * components and styles. All of them ship in every build, and the owner picks
 * the live one at /admin/appearance/.
 */
export interface SiteTheme {
  /** Folder name; lowercase letters, numbers, and single hyphens. */
  id: string
  name: string
  description: string
}

export const SITE_THEMES: readonly SiteTheme[] = [
  {
    id: 'terminal',
    name: 'Terminal',
    description:
      'A monospaced portfolio with an interactive shell and direct access to shipped work.',
  },
  {
    id: 'cutaway',
    name: 'Cutaway',
    description:
      'A layered view of selected products, from interface through data and delivery.',
  },
  {
    id: 'ruko',
    name: 'Ruko',
    description:
      'An illustrated street of Indonesian shophouses, with one storefront for each project.',
  },
  {
    id: 'sawah',
    name: 'Sawah',
    description:
      'A pixel-art field with a walkable hero and a calm view of the portfolio.',
  },
]

/** Served until the owner chooses a theme, or when the chosen one is not in this build. */
export const DEFAULT_SITE_THEME = 'terminal'
