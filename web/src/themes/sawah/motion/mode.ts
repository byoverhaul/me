import { MODE_IMAGE_READY_TIMEOUT_MS, STORAGE_KEYS } from '@/lib/constants'

const SKY = { day: '#cef5db', night: '#002837' }
/** Everything drawn once per mode; the names match data/art.ts. */
const ART = [
  'sky',
  'clouds-far',
  'clouds',
  'volcano',
  'land',
  'palm',
  'palm-near',
  'rifki',
  'terrace',
  'monitor',
  'case',
  'keyboard',
]

/** Fetches the other mode's art first, so night never falls on an empty field. */
function ready(mode: keyof typeof SKY) {
  const style = getComputedStyle(document.body)
  const loaded = ART.map((art) => {
    const url = style
      .getPropertyValue(`--${art}-${mode}`)
      .match(/url\(["']?(.+?)["']?\)/)?.[1]
    if (!url) return undefined
    const image = new Image()
    image.src = url
    return image.decode().catch(() => undefined)
  })
  return Promise.race([
    Promise.all(loaded),
    new Promise((resolve) => setTimeout(resolve, MODE_IMAGE_READY_TIMEOUT_MS)),
  ])
}

/** The switch between the day (light) and night (dark) fields. */
export function mountModeSwitch(button: HTMLButtonElement) {
  const root = document.documentElement
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')

  const sync = () => {
    const night = root.classList.contains('night')
    button.setAttribute('aria-checked', String(night))
    if (color) color.content = night ? SKY.night : SKY.day
  }

  // Reaching for the switch starts the download, so the press rarely waits.
  const prepare = () =>
    void ready(root.classList.contains('night') ? 'day' : 'night')
  button.addEventListener('pointerenter', prepare, { once: true })
  button.addEventListener('focus', prepare, { once: true })

  let switching = false
  button.addEventListener('click', async () => {
    if (switching) return
    switching = true
    const night = !root.classList.contains('night')
    await ready(night ? 'night' : 'day')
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
