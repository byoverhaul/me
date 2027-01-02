/** Pixels per second the scooter tops out at, and how briskly it gets there. */
const TOP_SPEED = 1_500
const RESPONSE = 5.5
const MAX_FRAME_STEP_SECONDS = 0.05
const OWN_SCROLL_HOLD_MS = 900
const POINTER_DWELL_MS = 90
const SCROLL_SETTLE_MS = 80
const SCROLL_EDGE_THRESHOLD_PX = 8

/**
 * The rider drives to the shop you point at, focus, scroll to, or choose with
 * the arrows. Shops are plain links to their project, so the street works the
 * same without any of this.
 */
export function mountStreet(street: HTMLElement) {
  const find = <T extends HTMLElement>(name: string) =>
    street.querySelector<T>(`[data-${name}]`)!
  const scroller = find('scroller')
  const track = find('track')
  const rider = find('rider')
  const shopName = find('parked-name')
  const trade = find('parked-trade')
  const shops = [...street.querySelectorAll<HTMLElement>('[data-shop]')]
  const buttons = [...street.querySelectorAll<HTMLButtonElement>('[data-ride]')]
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  let parked = -1
  let x = 0
  let speed = 0
  let target = 0
  let frame = 0
  let last = 0

  const place = () => {
    rider.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`
  }

  /** Where the scooter stands so that its middle is at the shop's door. */
  const stop = (index: number) => {
    const link = shops[index].querySelector('a')!
    const box = link.getBoundingClientRect()
    return (
      box.left -
      track.getBoundingClientRect().left +
      box.width / 2 -
      rider.offsetWidth / 2
    )
  }

  const drive = (now: number) => {
    // A long pause, such as a hidden tab, must not become one big jump.
    const step = Math.min((now - last) / 1_000, MAX_FRAME_STEP_SECONDS)
    last = now
    const gap = target - x
    const wanted = Math.max(-TOP_SPEED, Math.min(TOP_SPEED, gap * RESPONSE))
    speed += (wanted - speed) * Math.min(1, step * 9)
    x += speed * step
    if (Math.abs(gap) < 0.5 && Math.abs(speed) < 8) {
      x = target
      speed = 0
      frame = 0
      delete rider.dataset.riding
      // Facing back up the street would point the headlamp at nothing.
      rider.style.setProperty('--facing', '1')
      place()
      return
    }
    if (Math.abs(speed) > 30) {
      rider.style.setProperty('--facing', speed < 0 ? '-1' : '1')
    }
    place()
    frame = requestAnimationFrame(drive)
  }

  const rideTo = (index: number) => {
    if (index === parked) return
    shops[parked]?.removeAttribute('data-parked')
    parked = index
    const shop = shops[index]
    shop.setAttribute('data-parked', '')
    shopName.textContent = shop.dataset.name ?? ''
    trade.textContent = shop.dataset.trade ?? ''
    for (const button of buttons) {
      const next = index + Number(button.dataset.ride)
      button.setAttribute('aria-disabled', String(!shops[next]))
    }
    target = stop(index)
    if (reducedMotion.matches) {
      x = target
      place()
    } else if (!frame) {
      rider.dataset.riding = ''
      last = performance.now()
      frame = requestAnimationFrame(drive)
    }
  }

  // Scrolls that follow the rider must not send it anywhere else.
  let ownScrollEnds = 0
  const holdScroll = () => {
    ownScrollEnds = performance.now() + OWN_SCROLL_HOLD_MS
  }

  const reveal = (index: number) => {
    const link = shops[index].querySelector('a')!.getBoundingClientRect()
    const view = scroller.getBoundingClientRect()
    holdScroll()
    scroller.scrollBy({
      left: link.left + link.width / 2 - view.left - view.width / 2,
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    })
  }

  // A pointer passing over the street on its way elsewhere is not a choice.
  let dwell = 0
  shops.forEach((shop, index) => {
    const link = shop.querySelector('a')!
    link.addEventListener('pointerenter', ({ pointerType }) => {
      if (pointerType !== 'mouse') return
      clearTimeout(dwell)
      dwell = window.setTimeout(() => rideTo(index), POINTER_DWELL_MS)
    })
    link.addEventListener('pointerleave', () => clearTimeout(dwell))
    link.addEventListener('focus', () => {
      if (!link.matches(':focus-visible')) return
      holdScroll()
      rideTo(index)
    })
  })

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const next = parked + Number(button.dataset.ride)
      if (!shops[next]) return
      rideTo(next)
      reveal(next)
    })
  }

  // Scrolling the street brings the rider along to the shop in the middle.
  let settled = 0
  scroller.addEventListener(
    'scroll',
    () => {
      if (performance.now() < ownScrollEnds) return
      clearTimeout(settled)
      settled = window.setTimeout(() => {
        const view = scroller.getBoundingClientRect()
        const atStart = scroller.scrollLeft < SCROLL_EDGE_THRESHOLD_PX
        const atEnd =
          scroller.scrollLeft >
          scroller.scrollWidth - scroller.clientWidth - SCROLL_EDGE_THRESHOLD_PX
        const middle = view.left + view.width / 2
        const gaps = shops.map((shop) => {
          const box = shop.querySelector('a')!.getBoundingClientRect()
          return Math.abs(box.left + box.width / 2 - middle)
        })
        rideTo(
          atStart
            ? 0
            : atEnd
              ? shops.length - 1
              : gaps.indexOf(Math.min(...gaps)),
        )
      }, SCROLL_SETTLE_MS)
    },
    { passive: true },
  )

  new ResizeObserver(() => {
    if (parked < 0) return
    target = stop(parked)
    if (frame) return
    x = target
    place()
  }).observe(track)

  find('console').hidden = false
  x = -rider.offsetWidth * 1.5
  place()
  rideTo(0)
}
