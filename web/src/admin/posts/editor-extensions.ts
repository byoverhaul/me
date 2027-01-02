import { Node } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { uploadedAssetPath } from './asset-path'
import { CodeHighlight } from './code-highlight'
import { parseDisplayWidth } from './image-size'
import { imageView } from './image-view'

/**
 * Mirrors the CMS schema in `api/src/posts/post-extensions.ts`, which is
 * authoritative: the API rejects anything this editor might add beyond it.
 */
export const HEADING_LEVELS = [2, 3, 4] as const

/** Image attributes the CMS accepts, or false for any other image. */
export function readUploadedImage(img: Element) {
  const src = uploadedAssetPath(img.getAttribute('src') ?? '', location.origin)
  const width = Number(img.getAttribute('width'))
  const height = Number(img.getAttribute('height'))
  if (!src || !Number.isInteger(width) || !Number.isInteger(height)) return false
  if (width <= 0 || height <= 0) return false
  return {
    src,
    alt: img.getAttribute('alt') ?? '',
    width,
    height,
    displayWidth: parseDisplayWidth(img.getAttribute('data-display-width')),
  }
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
          const image = readUploadedImage(img)
          if (!image) return false
          const caption = element.querySelector('figcaption')?.textContent ?? ''
          return { ...image, caption }
        },
      },
      {
        tag: 'img[src]',
        getAttrs: (element) => {
          if (typeof element === 'string') return false
          const image = readUploadedImage(element)
          return image && { ...image, caption: '' }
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
    const displayWidth = parseDisplayWidth(HTMLAttributes.displayWidth)
    if (displayWidth !== null) imgAttrs['data-display-width'] = displayWidth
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

  addNodeView: () => imageView,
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
  CodeHighlight,
]

/** Same rule as the API: web, mail, site-relative, or in-page links. */
export const SAFE_HREF = /^(?:(?:https?|mailto):|\/(?!\/)|#)/i
