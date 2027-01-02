import { STORAGE_KEYS } from '../lib/constants'
import { slideMarker } from './motion'

/** Must match color-mode.js, which applies the saved mode on page load. */
const storageKey = STORAGE_KEYS.adminColorMode

function apply(mode: string | undefined) {
  if (mode === 'light' || mode === 'dark') {
    document.documentElement.dataset.colorMode = mode
  } else {
    delete document.documentElement.dataset.colorMode
  }
}

/** The System, Light, and Dark buttons in the profile menu. */
export function mountColorModeSwitch() {
  const buttons = [
    ...document.querySelectorAll<HTMLButtonElement>('[data-set-color-mode]'),
  ]
  const isSelected = (button: HTMLButtonElement) =>
    button.dataset.setColorMode ===
    (document.documentElement.dataset.colorMode ?? 'system')

  function sync() {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(isSelected(button)))
    }
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const previous = buttons.find(isSelected)
      const mode = button.dataset.setColorMode!
      if (previous === button) return
      try {
        if (mode === 'system') localStorage.removeItem(storageKey)
        else localStorage.setItem(storageKey, mode)
      } catch {
        // Storage is blocked; the choice lasts until the page closes.
      }
      const change = () => {
        apply(mode)
        sync()
        if (previous) slideMarker(previous, button)
      }
      // One fade for the whole page, instead of each color at its own pace.
      if (document.startViewTransition) document.startViewTransition(change)
      else change()
    })
  }

  // Keeps other open admin tabs in step.
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey) return
    apply(event.newValue ?? undefined)
    sync()
  })
  sync()
}
