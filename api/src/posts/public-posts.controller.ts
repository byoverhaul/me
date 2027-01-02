import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common'
import type { JSONContent } from '@tiptap/core'
import { PublicRoute } from '../admin/owner.guard'
import { assetContentPath } from '../assets/asset-inspector'
import {
  AssetsRepository,
  type AssetRecord,
} from '../assets/assets.repository'
import {
  CACHE_CONTROL_NO_STORE,
  HEADER_CACHE_CONTROL,
  PUBLIC_POSTS_ROUTE,
} from '../common/constants'
import type { PostSummary } from './post'
import { excerptFrom, plainText, readingMinutes } from './post-content'
import { parsePagination } from './post-input'
import { PostsRepository } from './posts.repository'

function toSummary(
  post: PostSummary,
  fallbackContent: JSONContent | null,
  assets: Map<string, AssetRecord>,
) {
  const cover = post.coverAssetId ? assets.get(post.coverAssetId) : undefined
  const og = post.ogAssetId ? assets.get(post.ogAssetId) : undefined
  return {
    slug: post.slug,
    title: post.title,
    excerpt:
      post.excerpt || (fallbackContent ? excerptFrom(plainText(fallbackContent)) : ''),
    publishedAt: post.publishedAt!,
    updatedAt: post.updatedAt,
    readingMinutes: readingMinutes(post.wordCount),
    coverImage: cover
      ? {
          src: assetContentPath(cover.id),
          alt: post.coverAlt,
          mimeType: cover.mimeType,
          width: cover.width,
          height: cover.height,
        }
      : null,
    ogImage: og
      ? {
          src: assetContentPath(og.id),
          mimeType: og.mimeType,
          width: og.width,
          height: og.height,
        }
      : null,
  }
}

/**
 * Published posts for the blog server. Not routed publicly by Traefik; the
 * Astro server calls it over the internal network.
 */
@Controller(PUBLIC_POSTS_ROUTE)
export class PublicPostsController {
  constructor(
    private readonly posts: PostsRepository,
    private readonly assets: AssetsRepository,
  ) {}

  @Get()
  @PublicRoute()
  @Header(HEADER_CACHE_CONTROL, CACHE_CONTROL_NO_STORE)
  list(@Query('limit') limit: unknown, @Query('offset') offset: unknown) {
    const pagination = parsePagination(limit, offset)
    const now = new Date().toISOString()
    const rows = this.posts.publicSummaries(now, pagination)
    const total =
      pagination.limit !== undefined ? this.posts.countPublic(now) : rows.length
    const ids = rows.flatMap((post) =>
      [post.coverAssetId, post.ogAssetId].filter((id): id is string =>
        Boolean(id),
      ),
    )
    const assets = this.assets.findMany(ids)
    return {
      posts: rows.map((post) => toSummary(post, post.fallbackContent, assets)),
      total,
    }
  }

  @Get(':slug')
  @PublicRoute()
  @Header(HEADER_CACHE_CONTROL, CACHE_CONTROL_NO_STORE)
  get(@Param('slug') slug: string) {
    const post = this.posts.findBySlug(slug)
    const now = new Date().toISOString()
    const live =
      post &&
      (post.status === 'published' || post.status === 'scheduled') &&
      post.publishedAt !== null &&
      post.publishedAt <= now
    if (!live) throw new NotFoundException('No published post has this slug.')
    const ids = [post.coverAssetId, post.ogAssetId].filter(
      (id): id is string => Boolean(id),
    )
    const assets = this.assets.findMany(ids)
    return { ...toSummary(post, post.content, assets), html: post.html }
  }
}
