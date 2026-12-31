/**
 * Motion that depends on measurements, so CSS alone cannot do it. Everything
 * else is in the stylesheets; the values here match the tokens in admin.css.
 */
const CURVE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
const MOVE = 280
const ENTER = 320
const STAGGER = 30
/** Later items arrive together, so a long list is never slow to appear. */
const MAX_STAGGERED = 8

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

/**
 * Runs `update`, which changes the children of `list`. Children that stay
 * slide to their new place and new ones rise in, one after another. Safe to
 * call mid-animation: a move starts from where the child is on screen.
 */
export function animateList(list: HTMLElement, update: () => void) {
  const before = new Map(
    [...list.children].map((child) => [
      child,
      child.getBoundingClientRect().top,
    ]),
  )
  for (const child of before.keys()) {
    for (const animation of child.getAnimations()) animation.cancel()
  }
  update()

  // Read every position before starting any animation.
  const after = [...list.children].map(
    (child) => [child, child.getBoundingClientRect()] as const,
  )
  let entered = 0
  for (const [child, { top, bottom }] of after) {
    const from = before.get(child)
    const start = from ?? top
    const visible =
      Math.max(bottom, start) > 0 && Math.min(top, start) < innerHeight
    if (!visible) continue

    if (from === undefined) {
      child.animate(
        {
          opacity: [0, 1],
          translate: [reducedMotion.matches ? '0' : '0 0.75rem', '0'],
        },
        {
          duration: ENTER,
          delay: Math.min(entered++, MAX_STAGGERED) * STAGGER,
          easing: CURVE_OUT,
          fill: 'backwards',
        },
      )
    } else if (from !== top && !reducedMotion.matches) {
      child.animate(
        { translate: [`0 ${from - top}px`, '0'] },
        { duration: MOVE, easing: CURVE_OUT },
      )
    }
  }
}

/**
 * Slides the marker behind the selected item from the previous one. The marker
 * is each item's `::before`, visible only on the selected item.
 */
export function slideMarker(from: HTMLElement, to: HTMLElement) {
  if (from === to || reducedMotion.matches) return
  const start = from.getBoundingClientRect()
  const end = to.getBoundingClientRect()
  to.animate(
    {
      transform: [
        `translateX(${start.left - end.left}px) scaleX(${start.width / end.width})`,
        'none',
      ],
    },
    { duration: MOVE, easing: CURVE_OUT, pseudoElement: '::before' },
  )
}

/** Fades new text in. Unchanged text is left alone, so it is not announced. */
export function swapText(element: HTMLElement, text: string) {
  if (element.textContent?.trim() === text) return
  element.textContent = text
  element.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' })
}
