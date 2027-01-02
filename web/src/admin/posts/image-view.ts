import type { NodeViewRenderer } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { NodeSelection } from '@tiptap/pm/state'
import {
  displayWidthFromPixels,
  displayWidthLabel,
  parseDisplayWidth,
} from './image-size'

/**
 * Shows an image with a handle on its right edge that resizes it. Widths are
 * set through the CSSOM because the admin CSP blocks inline style attributes.
 * The handle is for pointers only; the image dialog has the keyboard control.
 */
export const imageView: NodeViewRenderer = ({ node, editor, getPos }) => {
  let current = node
  const figure = document.createElement('figure')
  const frame = document.createElement('div')
  const image = document.createElement('img')
  const handle = document.createElement('span')
  const size = document.createElement('span')
  const caption = document.createElement('figcaption')

  figure.dataset.blogImage = ''
  frame.className = 'post-image-frame'
  image.decoding = 'async'
  handle.className = 'post-image-handle'
  handle.title = 'Drag to resize'
  handle.setAttribute('aria-hidden', 'true')
  size.className = 'post-image-size'
  size.setAttribute('aria-hidden', 'true')
  size.hidden = true
  frame.append(image, handle, size)
  figure.append(frame)

  function showWidth(width: number | null) {
    frame.style.width = width === null ? '' : `${width}%`
    frame.toggleAttribute('data-sized', width !== null)
    size.textContent = displayWidthLabel(width)
  }

  function render(next: Node) {
    current = next
    const { src, alt, width, height } = next.attrs
    if (image.getAttribute('src') !== src) image.src = String(src ?? '')
    image.alt = String(alt ?? '')
    if (width) image.width = Number(width)
    if (height) image.height = Number(height)
    showWidth(parseDisplayWidth(next.attrs.displayWidth))
    caption.textContent = String(next.attrs.caption ?? '').trim()
    if (caption.textContent) figure.append(caption)
    else caption.remove()
  }

  function commit(displayWidth: number) {
    const position = getPos()
    if (position === undefined) return
    const { tr } = editor.state
    tr.setNodeAttribute(position, 'displayWidth', displayWidth)
    tr.setSelection(NodeSelection.create(tr.doc, position))
    editor.view.dispatch(tr)
    editor.view.focus()
  }

  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !editor.isEditable) return
    event.preventDefault()
    const startX = event.clientX
    const startWidth = frame.offsetWidth
    const column = figure.clientWidth
    const drag = new AbortController()
    const { signal } = drag
    let dragged: number | null = null

    handle.setPointerCapture(event.pointerId)
    frame.setAttribute('data-resizing', '')
    size.hidden = false

    handle.addEventListener(
      'pointermove',
      ({ clientX }) => {
        if (dragged === null && clientX === startX) return
        dragged = displayWidthFromPixels(startWidth + clientX - startX, column)
        showWidth(dragged)
      },
      { signal },
    )
    // Also fires after pointerup and pointercancel, so a drag always ends.
    handle.addEventListener(
      'lostpointercapture',
      () => finish(dragged),
      { signal },
    )
    handle.addEventListener('pointercancel', () => finish(null), { signal })
    window.addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape') return
        key.preventDefault()
        finish(null)
      },
      { signal, capture: true },
    )

    function finish(width: number | null) {
      drag.abort()
      frame.removeAttribute('data-resizing')
      size.hidden = true
      if (width === null) render(current)
      else commit(width)
    }
  })
  // Without this the browser starts dragging the whole figure.
  handle.addEventListener('mousedown', (event) => event.preventDefault())

  render(node)
  return {
    dom: figure,
    update(next) {
      if (next.type !== current.type) return false
      render(next)
      return true
    },
    stopEvent: (event) => event.target === handle,
    ignoreMutation: () => true,
  }
}
