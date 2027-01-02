import { isStill } from './ambient'
import { BLINK, IDLE, TICK, TURN, WALK, WAVE } from './sprite'

/** Art pixels per tick. */
const SPEED = 3
const EDGE = 22
const DEFAULT_BUBBLE_DURATION_MS = 4_000
const INITIAL_BUBBLE_DURATION_MS = 8_000
const WAVE_INTERVAL_MS = 160
const BLINK_DURATION_MS = 140
const BLINK_MIN_DELAY_MS = 2_500
const BLINK_DELAY_JITTER_MS = 3_000

/** What the character says, one line per click. Keep every line true. */
const LINES = [
  'Hi! I’m Rifki.',
  'I’ve been building for the web since 2018.',
  'The work is just down this path.',
  'Got a role in mind? Email me.',
]

/**
 * Walks the character along the path. A click on the path is a destination, the
 * arrow keys steer while the character has focus, and a click on the character
 * says hi. Reduced motion skips the walk and goes straight to the place.
 * Positions are art pixels from the middle. The first one comes from the
 * stylesheet, and is kept through a resize until the visitor moves him.
 */
export function mountWalker(stage: HTMLElement) {
  const rifki = stage.querySelector<HTMLButtonElement>('[data-rifki]')
  const actor = stage.querySelector<HTMLElement>('[data-actor]')
  const bubble = stage.querySelector<HTMLElement>('[data-bubble]')
  const status = stage.querySelector<HTMLElement>('[data-status]')
  const marker = stage.querySelector<HTMLElement>('[data-marker]')
  if (!rifki || !actor || !bubble || !status || !marker) return

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const pixel = () =>
    parseFloat(getComputedStyle(stage).getPropertyValue('--px')) || 2
  const limit = () => Math.max(0, stage.clientWidth / pixel() / 2 - EDGE)
  const clamp = (value: number) =>
    Math.round(Math.min(limit(), Math.max(-limit(), value)))

  let x = 0
  let target = 0
  let moved = false
  let facing = -1
  let line = 0
  let running = 0
  let last = 0
  let ticks = 0
  let quiet = 0
  let blink = 0
  let wave = 0

  const show = (frame: number) =>
    actor.style.setProperty('--frame', String(frame))
  /** Turns him, by way of the turning frame when he is already walking. */
  const face = (direction: number) => {
    if (Math.sign(direction) !== facing) ticks = 0
    facing = Math.sign(direction)
    actor.style.setProperty('--face', String(facing))
  }

  /** Keeps the bubble inside the window near an edge. */
  const placeBubble = () => {
    // Measuring it on every step of a walk would lay the page out each time.
    if (bubble.hidden) return
    const middle = stage.clientWidth / 2 + x * pixel()
    const half = bubble.offsetWidth / 2 + pixel() * 4
    const shift =
      Math.max(0, half - middle) - Math.max(0, middle + half - stage.clientWidth)
    bubble.style.setProperty('--shift', `${shift}px`)
  }

  const place = () => {
    actor.style.setProperty('--x', String(x))
    placeBubble()
  }

  const placeAtStart = () => {
    actor.style.removeProperty('--x')
    const { left, width } = actor.getBoundingClientRect()
    const middle = stage.getBoundingClientRect().left + stage.clientWidth / 2
    x = target = clamp((left + width / 2 - middle) / pixel())
    place()
  }

  const say = (text: string, time = DEFAULT_BUBBLE_DURATION_MS) => {
    clearTimeout(quiet)
    bubble.textContent = text
    bubble.hidden = false
    placeBubble()
    quiet = window.setTimeout(() => (bubble.hidden = true), time)
  }

  const stop = () => {
    cancelAnimationFrame(running)
    running = 0
    marker.hidden = true
    show(IDLE)
  }

  const step = (now: number) => {
    running = requestAnimationFrame(step)
    if (now - last < TICK) return
    // After a pause, such as a hidden tab, carry on from the same place.
    last = now - last > TICK * 4 ? now : last + TICK

    const distance = target - x
    if (distance === 0) {
      stop()
      return
    }
    x += Math.sign(distance) * Math.min(SPEED, Math.abs(distance))
    ticks += 1
    show(ticks < 3 ? TURN : WALK[Math.floor(ticks / 2) % WALK.length])
    place()
  }

  const walkTo = (position: number) => {
    target = clamp(position)
    if (target === x) return
    moved = true
    clearInterval(wave)
    face(target - x)
    if (reducedMotion.matches) {
      x = target
      place()
      return
    }
    if (running) return
    ticks = 0
    last = performance.now()
    running = requestAnimationFrame(step)
  }

  stage.addEventListener('click', (event) => {
    if ((event.target as Element).closest('[data-rifki]')) return
    const middle = stage.getBoundingClientRect().left + stage.clientWidth / 2
    walkTo((event.clientX - middle) / pixel())
    if (!running) return
    bubble.hidden = true
    marker.style.setProperty('--x', String(target))
    marker.hidden = false
  })

  rifki.addEventListener('click', () => {
    target = x
    stop()
    const text = LINES[line % LINES.length]
    line += 1
    say(text)
    status.textContent = text
    if (reducedMotion.matches) return
    clearInterval(wave)
    let beat = 0
    show(WAVE[0])
    wave = window.setInterval(() => {
      beat += 1
      if (beat < 7) {
        show(WAVE[beat % 2])
        return
      }
      clearInterval(wave)
      show(IDLE)
    }, WAVE_INTERVAL_MS)
  })

  const keys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }
  rifki.addEventListener('keydown', (event) => {
    const direction = keys[event.key]
    if (!direction || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    bubble.hidden = true
    // Reduced motion moves one stride per press instead.
    walkTo(reducedMotion.matches ? x + direction * 24 : direction * limit())
  })
  const halt = () => {
    if (marker.hidden) target = x
  }
  rifki.addEventListener('keyup', (event) => {
    if (keys[event.key]) halt()
  })
  rifki.addEventListener('blur', halt)

  new ResizeObserver(() => {
    if (!moved) {
      placeAtStart()
      return
    }
    if (running) target = clamp(target)
    x = clamp(x)
    place()
  }).observe(stage)

  const scheduleBlink = () => {
    blink = window.setTimeout(
      () => {
        const idle = () => actor.style.getPropertyValue('--frame') === '0'
        if (idle() && !isStill()) {
          show(BLINK)
          setTimeout(() => {
            if (actor.style.getPropertyValue('--frame') === '1') show(IDLE)
          }, BLINK_DURATION_MS)
        }
        scheduleBlink()
      },
      BLINK_MIN_DELAY_MS + Math.random() * BLINK_DELAY_JITTER_MS,
    )
  }
  placeAtStart()
  show(IDLE)
  if (!reducedMotion.matches) scheduleBlink()
  reducedMotion.addEventListener('change', () => {
    clearTimeout(blink)
    if (reducedMotion.matches) stop()
    else scheduleBlink()
  })

  say('Pick a spot on the path and I’ll walk there.', INITIAL_BUBBLE_DURATION_MS)
}
