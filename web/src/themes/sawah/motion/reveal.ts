/**
 * Plays an element's entrance the first time it scrolls into view. Only
 * content below the window is ever hidden, and only once this script runs, so
 * nothing flashes on load and the page is complete without JavaScript.
 * The two states are styled in styles/theme.css.
 */
export function mountReveals(root: ParentNode = document) {
  if (!('IntersectionObserver' in window)) return

  const elements = [...root.querySelectorAll<HTMLElement>('[data-reveal]')]
  // Read every position before the first write, to lay the page out once.
  const below = elements.filter(
    (element) => element.getBoundingClientRect().top >= window.innerHeight,
  )
  if (below.length === 0) return

  const show: IntersectionObserverCallback = (entries, observer) => {
    for (const { boundingClientRect, isIntersecting, target } of entries) {
      if (!isIntersecting) continue
      observer.unobserve(target)
      target.removeAttribute('data-wait')
      // After a jump down the page it comes in from above, where rising into
      // place would run against the scroll. Then it is simply there.
      if (boundingClientRect.top >= 0) target.setAttribute('data-in', '')
    }
  }
  // Start a little inside the window, where the motion can be seen.
  const inside = new IntersectionObserver(show, { rootMargin: '0px 0px -10%' })
  // The footer may never climb that far.
  const atEdge = new IntersectionObserver(show)

  for (const element of below) {
    element.setAttribute('data-wait', '')
    const observer = element.closest('footer') ? atEdge : inside
    observer.observe(element)
  }
}
