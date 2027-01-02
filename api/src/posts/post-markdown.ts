import { isDeepStrictEqual } from 'node:util'
import type { JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import {
  EMPTY_DOCUMENT,
  InvalidPostContent,
  renderPostContent,
  validatePostContent,
  type RenderedPostContent,
} from './post-content'
import { HEADING_LEVELS, postExtensions } from './post-extensions'

export const MARKDOWN_MAX_LENGTH = 200_000
export const MARKDOWN_MAX_DEPTH = 32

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

function assertSupported(tokens: readonly MarkdownToken[], depth = 0) {
  if (depth > MARKDOWN_MAX_DEPTH) {
    throw new InvalidPostContent(
      `Markdown nesting is too deep (maximum ${MARKDOWN_MAX_DEPTH} levels).`,
    )
  }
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
    if (token.tokens) assertSupported(token.tokens, depth + 1)
    if (token.items) assertSupported(token.items, depth + 1)
  }
}

function parseMarkdown(source: string): JSONContent {
  if (source.length > MARKDOWN_MAX_LENGTH) {
    throw new InvalidPostContent(
      `Markdown must be ${MARKDOWN_MAX_LENGTH} characters or fewer.`,
    )
  }
  if (source.trim() === '') return EMPTY_DOCUMENT
  let tokens: MarkdownToken[]
  try {
    tokens = markdown.instance.lexer(source) as MarkdownToken[]
  } catch (error) {
    if (error instanceof RangeError) {
      throw new InvalidPostContent(
        `Markdown nesting is too deep (maximum ${MARKDOWN_MAX_DEPTH} levels).`,
      )
    }
    throw error
  }
  assertSupported(tokens)
  return markdown.parse(source)
}

/** Converts Markdown to validated Tiptap JSON without rendering HTML. */
export function markdownToPostJson(source: string): JSONContent {
  return validatePostContent(parseMarkdown(source))
}

/** Converts Markdown to a validated post document, or explains what to change. */
export function markdownToPostContent(source: string): RenderedPostContent {
  return renderPostContent(parseMarkdown(source))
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
      markdownToPostJson(source),
      validatePostContent(json),
    )
  } catch (error) {
    if (error instanceof InvalidPostContent) return false
    throw error
  }
}
