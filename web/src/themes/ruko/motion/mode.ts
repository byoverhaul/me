import { MODE_IMAGE_READY_TIMEOUT_MS, STORAGE_KEYS } from '@/lib/constants'

const SKY = { day: '#2aa9c8', night: '#0f0d43' }

/** Pictures of the mode being switched to that are in view now. */
function incoming(night: boolean) {
  const images = document.querySelectorAll<HTMLImageElement>(
    night ? 'img.at-night' : 'img.at-day',
  )
  return [...images].filter((image) => {
    const box = image.parentElement?.getBoundingClientRect()
    return (
      box &&
      box.bottom > 0 &&
      box.top < innerHeight &&
      box.right > 0 &&
      box.left < innerWidth
    )
  })
}

/** Fetches them first, so dusk does not fall on empty plots. */
function ready(night: boolean) {
  const loaded = incoming(night).map((image) => {
    const copy = new Image()
    copy.src = image.src
    return copy.decode().catch(() => undefined)
  })
  return Promise.race([
    Promise.all(loaded),
    new Promise((resolve) => setTimeout(resolve, MODE_IMAGE_READY_TIMEOUT_MS)),
  ])
}

/** Day and night: one cross-fade of the whole street. */
export function mountModeSwitch(button: HTMLButtonElement) {
  const root = document.documentElement
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')

  const sync = () => {
    const night = root.classList.contains('night')
    button.setAttribute('aria-checked', String(night))
    if (color) color.content = night ? SKY.night : SKY.day
  }

  let switching = false
  button.addEventListener('click', async () => {
    if (switching) return
    switching = true
    const night = !root.classList.contains('night')
    await ready(night)
    const apply = () => {
      root.classList.toggle('night', night)
      sync()
    }
    if (reducedMotion.matches || !document.startViewTransition) apply()
    else document.startViewTransition(apply)
    try {
      localStorage.setItem(STORAGE_KEYS.theme, night ? 'dark' : 'light')
    } catch {
      // Storage can be blocked; the choice then lasts for this page.
    }
    switching = false
  })

  sync()
  button.hidden = false
}
