import { BadRequestException } from '@nestjs/common'
import { isAssetId } from '../assets/asset-inspector'
import {
  POSTS_PAGE_MAX_LIMIT,
  POSTS_PAGE_MIN_LIMIT,
} from '../common/constants'
import { isPostStatus, type PostStatus } from './post-status'
import { isValidSlug, SLUG_MAX_LENGTH } from './slug'

export const TITLE_MAX_LENGTH = 200
export const EXCERPT_MAX_LENGTH = 300
export const COVER_ALT_MAX_LENGTH = 300

export interface PostDraftInput {
  title: string
  slug?: string
  excerpt: string
  content?: unknown
  coverAssetId: string | null
  coverAlt: string
  ogAssetId: string | null
}

export interface PostUpdateInput extends PostDraftInput {
  updatedAt: string
}

export interface StatusChangeInput {
  status: PostStatus
  publishAt?: string
  updatedAt: string
}

export interface PostListPagination {
  limit?: number
  offset?: number
}

function asObject(body: unknown) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Send the post as a JSON object.')
  }
  return body as Record<string, unknown>
}

function text(value: unknown, field: string, max: number) {
  if (value === undefined) return ''
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be text.`)
  }
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new BadRequestException(
      `${field} must be ${max} characters or fewer.`,
    )
  }
  return trimmed
}

function slug(value: unknown) {
  if (value === undefined || value === '') return undefined
  if (typeof value !== 'string' || !isValidSlug(value)) {
    throw new BadRequestException(
      `Slug must use lowercase letters, numbers, and single hyphens, up to ${SLUG_MAX_LENGTH} characters.`,
    )
  }
  return value
}

function assetId(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || !isAssetId(value)) {
    throw new BadRequestException(`${field} must be a valid asset ID.`)
  }
  return value
}

function timestamp(value: unknown, field: string) {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new BadRequestException(`${field} must be an ISO 8601 date and time.`)
  }
  return new Date(value).toISOString()
}

export function updatedAtToken(value: unknown) {
  return timestamp(value, 'updatedAt')
}

export function parseDraft(body: unknown): PostDraftInput {
  const input = asObject(body)
  const coverAssetId = assetId(input.coverAssetId, 'coverAssetId')
  return {
    title: text(input.title, 'Title', TITLE_MAX_LENGTH),
    slug: slug(input.slug),
    excerpt: text(input.excerpt, 'Excerpt', EXCERPT_MAX_LENGTH),
    content: input.content,
    coverAssetId,
    coverAlt: coverAssetId
      ? text(input.coverAlt, 'Cover alt text', COVER_ALT_MAX_LENGTH)
      : '',
    ogAssetId: assetId(input.ogAssetId, 'ogAssetId'),
  }
}

export function parseUpdate(body: unknown): PostUpdateInput {
  const input = asObject(body)
  return { ...parseDraft(input), updatedAt: updatedAtToken(input.updatedAt) }
}

export function parseStatusChange(body: unknown): StatusChangeInput {
  const input = asObject(body)
  if (!isPostStatus(input.status)) {
    throw new BadRequestException(
      'Status must be draft, scheduled, published, or archived.',
    )
  }
  return {
    status: input.status,
    publishAt:
      input.publishAt === undefined
        ? undefined
        : timestamp(input.publishAt, 'publishAt'),
    updatedAt: updatedAtToken(input.updatedAt),
  }
}

export function parseStatusFilter(value: unknown) {
  if (value === undefined || value === '') return undefined
  if (!isPostStatus(value)) {
    throw new BadRequestException(
      'Filter by draft, scheduled, published, or archived.',
    )
  }
  return value
}

function parseQueryInt(value: unknown): number | undefined {
  if (value === undefined || value === '') return undefined
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return Number.NaN
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : Number.NaN
}

export function parsePagination(
  limitValue: unknown,
  offsetValue: unknown,
): PostListPagination {
  const limit = parseQueryInt(limitValue)
  if (
    limit !== undefined &&
    (!Number.isInteger(limit) ||
      limit < POSTS_PAGE_MIN_LIMIT ||
      limit > POSTS_PAGE_MAX_LIMIT)
  ) {
    throw new BadRequestException(
      `Limit must be an integer between ${POSTS_PAGE_MIN_LIMIT} and ${POSTS_PAGE_MAX_LIMIT}.`,
    )
  }

  const offset = parseQueryInt(offsetValue)
  if (offset !== undefined && (!Number.isInteger(offset) || offset < 0)) {
    throw new BadRequestException('Offset must be a non-negative integer.')
  }

  if (limit === undefined && offset === undefined) return {}
  return {
    limit: limit ?? POSTS_PAGE_MAX_LIMIT,
    offset: offset ?? 0,
  }
}
