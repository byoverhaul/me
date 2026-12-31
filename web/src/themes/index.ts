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
      'Monospaced operational console with a live shell, log backdrop, and green signals.',
  },
  {
    id: 'cutaway',
    name: 'Cutaway',
    description:
      'Dark and cinematic. Products open into their layers, from interface to data.',
  },
  {
    id: 'ruko',
    name: 'Ruko',
    description:
      'An illustrated street of Indonesian shophouses, one per project. Dark mode is the same street at night.',
  },
  {
    id: 'sawah',
    name: 'Sawah',
    description:
      'Pixel art paddy fields in East Java, with a walkable hero. Dark mode is the same fields at night.',
  },
]

/** Served until the owner chooses a theme, or when the chosen one is not in this build. */
export const DEFAULT_SITE_THEME = 'terminal'
