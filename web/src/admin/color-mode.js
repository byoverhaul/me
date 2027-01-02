/*
 * Applies the saved color mode before the first paint, so a page never flashes
 * the other one. A plain blocking script: the admin CSP blocks inline ones, and
 * modules run too late. No saved mode means following the system.
 * Keep the storage key in sync with `STORAGE_KEYS.adminColorMode`.
 */
const ADMIN_COLOR_MODE_STORAGE_KEY = 'admin-color-mode'
try {
  const mode = localStorage.getItem(ADMIN_COLOR_MODE_STORAGE_KEY)
  if (mode === 'light' || mode === 'dark') {
    document.documentElement.dataset.colorMode = mode
  }
} catch {
  // Storage is blocked, so follow the system.
}
