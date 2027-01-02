import { Node } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'

/**
 * The Tiptap schema the CMS accepts. Keep it in step with the admin editor's
 * `web/src/admin/posts/editor-extensions.ts`; this copy is authoritative and
 * rejects anything outside it. H1 is reserved for the post title.
 */
export const HEADING_LEVELS = [2, 3, 4] as const
export const LINK_PROTOCOLS = ['http', 'https', 'mailto'] as const

/** Smallest share of the text column, in percent, an image can be shown at. */
export const IMAGE_MIN_DISPLAY_WIDTH = 20

/** An image's share of the text column in percent, or null for its own size. */
export function isDisplayWidth(value: unknown): value is number | null {
  return (
    value === null ||
    (Number.isInteger(value) &&
      Number(value) >= IMAGE_MIN_DISPLAY_WIDTH &&
      Number(value) <= 100)
  )
}

function readDisplayWidth(img: Element) {
  const value = Number(img.getAttribute('data-display-width'))
  return isDisplayWidth(value) ? value : null
}

export const BlogImage = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
      width: { default: null },
      height: { default: null },
      caption: { default: '' },
      displayWidth: { default: null },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-blog-image]',
        getAttrs: (element) => {
          if (typeof element === 'string') return false
          const img = element.querySelector('img')
          if (!img) return false
          const caption = element.querySelector('figcaption')?.textContent ?? ''
          const width = Number(img.getAttribute('width'))
          const height = Number(img.getAttribute('height'))
          return {
            src: img.getAttribute('src'),
            alt: img.getAttribute('alt') ?? '',
            width: Number.isInteger(width) && width > 0 ? width : null,
            height: Number.isInteger(height) && height > 0 ? height : null,
            caption,
            displayWidth: readDisplayWidth(img),
          }
        },
      },
      {
        tag: 'img[src]',
        getAttrs: (element) => {
          if (typeof element === 'string') return false
          const width = Number(element.getAttribute('width'))
          const height = Number(element.getAttribute('height'))
          return {
            src: element.getAttribute('src'),
            alt: element.getAttribute('alt') ?? '',
            width: Number.isInteger(width) && width > 0 ? width : null,
            height: Number.isInteger(height) && height > 0 ? height : null,
            caption: '',
            displayWidth: readDisplayWidth(element),
          }
        },
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    const imgAttrs: Record<string, string | number> = {
      src: String(HTMLAttributes.src ?? ''),
      alt: String(HTMLAttributes.alt ?? ''),
      loading: 'lazy',
      decoding: 'async',
    }
    if (typeof HTMLAttributes.width === 'number') {
      imgAttrs.width = HTMLAttributes.width
    }
    if (typeof HTMLAttributes.height === 'number') {
      imgAttrs.height = HTMLAttributes.height
    }
    const { displayWidth } = HTMLAttributes
    if (isDisplayWidth(displayWidth) && displayWidth !== null) {
      // Inline, so every site theme shows the size without its own rule.
      imgAttrs['data-display-width'] = displayWidth
      imgAttrs.style = `width: ${displayWidth}%`
    }
    const caption =
      typeof HTMLAttributes.caption === 'string'
        ? HTMLAttributes.caption.trim()
        : ''
    if (caption) {
      return [
        'figure',
        { 'data-blog-image': '' },
        ['img', imgAttrs],
        ['figcaption', {}, caption],
      ]
    }
    return ['figure', { 'data-blog-image': '' }, ['img', imgAttrs]]
  },
})

export const postExtensions = [
  StarterKit.configure({
    heading: { levels: [...HEADING_LEVELS] },
    link: {
      openOnClick: false,
      autolink: true,
      protocols: [...LINK_PROTOCOLS],
    },
  }),
  BlogImage,
]
