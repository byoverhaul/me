/*
 * Applies the saved color mode before the first paint, so a page never flashes
 * the other one. A plain blocking script: the admin CSP blocks inline ones, and
 * modules run too late. No saved mode means following the system.
 */
try {
  const mode = localStorage.getItem('admin-color-mode')
  if (mode === 'light' || mode === 'dark') {
    document.documentElement.dataset.colorMode = mode
  }
} catch {
  // Storage is blocked, so follow the system.
}
