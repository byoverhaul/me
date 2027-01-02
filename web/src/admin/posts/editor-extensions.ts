import { Node } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'

/**
 * Mirrors the CMS schema in `api/src/posts/post-extensions.ts`, which is
 * authoritative: the API rejects anything this editor might add beyond it.
 */
export const HEADING_LEVELS = [2, 3, 4] as const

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

export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [...HEADING_LEVELS] },
    link: {
      openOnClick: false,
      autolink: true,
      protocols: ['http', 'https', 'mailto'],
    },
  }),
  BlogImage,
]

/** Same rule as the API: web, mail, site-relative, or in-page links. */
export const SAFE_HREF = /^(?:(?:https?|mailto):|\/(?!\/)|#)/i
