import { isDeepStrictEqual } from 'node:util'
import type { JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import {
  InvalidPostContent,
  renderPostContent,
  type RenderedPostContent,
} from './post-content'
import { HEADING_LEVELS, postExtensions } from './post-extensions'

const markdown = new MarkdownManager({ extensions: postExtensions })

/**
 * Markdown the post schema can hold. The converter silently drops or flattens
 * anything else (a table simply vanishes), so other tokens must be rejected.
 */
const SUPPORTED_TOKENS = new Set([
  'blockquote',
  'br',
  'code',
  'codespan',
  'def',
  'del',
  'em',
  'escape',
  'heading',
  'hr',
  'link',
  'list',
  'list_item',
  'paragraph',
  'space',
  'strong',
  'text',
  'underline',
])

const REJECTIONS: Record<string, string> = {
  checkbox: 'Task lists are not supported. Use a plain list.',
  html: 'HTML is not supported. Wrap literal tags in backticks.',
  image: 'Images are not supported in Markdown. Add them in the admin editor.',
  table: 'Tables are not supported. Use a list or a code block.',
}

interface MarkdownToken {
  type: string
  depth?: number
  tokens?: MarkdownToken[]
  items?: MarkdownToken[]
}

function assertSupported(tokens: readonly MarkdownToken[]) {
  for (const token of tokens) {
    if (!SUPPORTED_TOKENS.has(token.type)) {
      throw new InvalidPostContent(
        REJECTIONS[token.type] ??
          `Markdown "${token.type}" formatting is not supported.`,
      )
    }
    if (
      token.type === 'heading' &&
      !HEADING_LEVELS.includes(token.depth as never)
    ) {
      throw new InvalidPostContent(
        'Headings must be level 2, 3, or 4. The post title is the only level 1 heading.',
      )
    }
    if (token.tokens) assertSupported(token.tokens)
    if (token.items) assertSupported(token.items)
  }
}

/** Converts Markdown to a validated post document, or explains what to change. */
export function markdownToPostContent(source: string): RenderedPostContent {
  assertSupported(markdown.instance.lexer(source) as MarkdownToken[])
  return renderPostContent(markdown.parse(source))
}

/**
 * Markdown for a stored document. `lossless` is false when converting it back
 * would change the post, as with images, so callers must not overwrite it.
 */
export function postContentToMarkdown(json: JSONContent) {
  const source = markdown.serialize(json)
  return { markdown: source, lossless: isLossless(json, source) }
}

function isLossless(json: JSONContent, source: string) {
  try {
    return isDeepStrictEqual(
      markdownToPostContent(source).json,
      renderPostContent(json).json,
    )
  } catch (error) {
    if (error instanceof InvalidPostContent) return false
    throw error
  }
}
