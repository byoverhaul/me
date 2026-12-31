/**
 * Ambient motion is what loops on its own: birds, breeze, fireflies, the wave.
 * It lives inside [data-ambient] elements and only runs while one is in the
 * window. The browser works on every frame of a running loop even when nobody
 * sees it. The paused state is styled in styles/theme.css.
 */
export function mountAmbient() {
  if (!('IntersectionObserver' in window)) return

  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      target.toggleAttribute('data-away', !isIntersecting)
    }
  })
  for (const element of document.querySelectorAll('[data-ambient]')) {
    observer.observe(element)
  }
}
