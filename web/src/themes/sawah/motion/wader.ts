import { IDLE, TICK, TURN, WALK } from './sprite'

/** Art pixels per tick: a stroll, and a run when a fast scroll leaves him behind. */
const STROLL = 2
const RUN = 8
/** Shorter moves would only make him twitch. */
const NUDGE = 3
/** Ticks spent on the turning frame. */
const PIVOT = 2
/** How close he gets to the sides, as a share of the width. */
const SIDE = 0.12

/**
 * Walks the character through the rice as its terrace crosses the window. The
 * scroll sets where he is heading and he goes there on foot, so he stops when
 * the scroll does and turns around when it goes back up. Reduced motion leaves
 * him where the stylesheet puts him.
 */
export function mountWader(wader: HTMLElement) {
  const terrace = wader.parentElement
  if (!terrace || !('IntersectionObserver' in window)) return

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const toLeft = wader.dataset.wader === 'left'
  let x = 0
  let target = 0
  let running = 0
  let last = 0
  let ticks = 0
  let turning = 0
  let facing = toLeft ? -1 : 1
  let pixel = 2

  const aim = () => {
    pixel =
      parseFloat(getComputedStyle(terrace).getPropertyValue('--px')) || pixel
    const { top, height, width } = terrace.getBoundingClientRect()
    const passed = 1 - (top + height / 2) / window.innerHeight
    const share = Math.min(1, Math.max(0, passed))
    const along = SIDE + (toLeft ? 1 - share : share) * (1 - SIDE * 2)
    target = Math.round((width * along) / pixel)
  }
  const place = () => wader.style.setProperty('--at', `${x * pixel}px`)
  const show = (frame: number) =>
    wader.style.setProperty('--frame', String(frame))

  const stop = () => {
    cancelAnimationFrame(running)
    running = 0
    show(IDLE)
  }

  const step = (now: number) => {
    running = requestAnimationFrame(step)
    if (now - last < TICK) return
    last = now - last > TICK * 4 ? now : last + TICK

    const distance = target - x
    if (distance === 0) {
      stop()
      return
    }
    const direction = Math.sign(distance)
    if (direction !== facing) {
      facing = direction
      turning = PIVOT
      wader.style.setProperty('--face', String(facing))
    }
    if (turning > 0) {
      turning -= 1
      show(TURN)
      return
    }
    const away = Math.abs(distance)
    const stride = Math.min(RUN, Math.max(STROLL, Math.ceil(away / 12)))
    x += direction * Math.min(stride, away)
    ticks += 1
    show(WALK[Math.floor(ticks / 2) % WALK.length])
    place()
  }

  const follow = () => {
    if (reducedMotion.matches) return
    aim()
    if (running || Math.abs(target - x) < NUDGE) return
    last = performance.now()
    running = requestAnimationFrame(step)
  }

  /** Puts him on the spot, for when nobody sees him move. */
  const settle = () => {
    stop()
    if (reducedMotion.matches) {
      wader.style.removeProperty('--at')
      return
    }
    aim()
    x = target
    place()
  }

  // The margin has him in place before the first rows of the terrace show.
  new IntersectionObserver(
    ([{ isIntersecting }]) => {
      settle()
      if (isIntersecting) {
        window.addEventListener('scroll', follow, { passive: true })
      } else {
        window.removeEventListener('scroll', follow)
      }
    },
    { rootMargin: '25% 0px' },
  ).observe(terrace)
  window.addEventListener('resize', settle)
  reducedMotion.addEventListener('change', settle)
}
