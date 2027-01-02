import { STORAGE_KEYS } from '@/lib/constants'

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

/** Whether the visitor paused the loops. */
export const isStill = () =>
  document.documentElement.classList.contains('still')

/**
 * The switch that pauses every loop, for WCAG 2.2.2. The choice is saved, and
 * layouts/Layout.astro applies it before the first paint. Reduced motion has
 * already stopped the loops, so the switch hides then.
 */
export function mountMotionSwitch(button: HTMLButtonElement) {
  const label = button.querySelector<HTMLElement>('[data-motion-label]')
  if (!label || !document.querySelector('[data-ambient]')) return

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const sync = () => {
    label.textContent = isStill() ? 'Play motion' : 'Pause motion'
    button.hidden = reducedMotion.matches
  }

  button.addEventListener('click', () => {
    const still = document.documentElement.classList.toggle('still')
    sync()
    try {
      if (still) localStorage.setItem(STORAGE_KEYS.motion, 'still')
      else localStorage.removeItem(STORAGE_KEYS.motion)
    } catch {
      // Storage can be blocked; the choice then lasts for this page.
    }
  })
  reducedMotion.addEventListener('change', sync)
  sync()
}
