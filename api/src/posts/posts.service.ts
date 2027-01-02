import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  assetContentPath,
  OG_ASSET_MIME_TYPES,
  type AssetMimeType,
} from '../assets/asset-inspector'
import {
  AssetsRepository,
  type AssetRecord,
  type PostAssetRef,
} from '../assets/assets.repository'
import { AssetsService } from '../assets/assets.service'
import { Database } from '../database/database'
import type { Post, PostSummary } from './post'
import {
  EMPTY_DOCUMENT,
  InvalidPostContent,
  readingMinutes,
  renderPostContent,
} from './post-content'
import type {
  PostDraftInput,
  PostListPagination,
  PostUpdateInput,
  StatusChangeInput,
} from './post-input'
import {
  canDelete,
  canTransition,
  effectiveStatus,
  nextStatuses,
  POST_STATUSES,
  type PostStatus,
} from './post-status'
import { PostsRepository } from './posts.repository'
import { SLUG_MAX_LENGTH, slugify } from './slug'

const STALE_POST =
  'This post changed in another tab. Reload to see the latest version.'

export interface PostAssetMedia {
  id: string
  src: string
  mimeType: AssetMimeType
  width: number
  height: number
}

export interface PostCoverMedia extends PostAssetMedia {
  alt: string
}

function hydrateCover(
  post: PostSummary,
  assets: Map<string, AssetRecord>,
): PostCoverMedia | null {
  if (!post.coverAssetId) return null
  const asset = assets.get(post.coverAssetId)
  if (!asset) return null
  return {
    id: asset.id,
    src: assetContentPath(asset.id),
    alt: post.coverAlt,
    mimeType: asset.mimeType,
    width: asset.width,
    height: asset.height,
  }
}

function hydrateOg(
  post: PostSummary,
  assets: Map<string, AssetRecord>,
): PostAssetMedia | null {
  if (!post.ogAssetId) return null
  const asset = assets.get(post.ogAssetId)
  if (!asset) return null
  return {
    id: asset.id,
    src: assetContentPath(asset.id),
    mimeType: asset.mimeType,
    width: asset.width,
    height: asset.height,
  }
}

/** A post as the admin sees it: scheduling resolved, with allowed actions. */
export function toAdminPost(
  post: Post,
  now = new Date(),
  assets = new Map<string, AssetRecord>(),
) {
  return {
    ...toAdminSummary(post, now, assets),
    content: post.content,
  }
}

export function toAdminSummary(
  post: PostSummary,
  now = new Date(),
  assets = new Map<string, AssetRecord>(),
) {
  const status = effectiveStatus(post.status, post.publishedAt, now)
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    wordCount: post.wordCount,
    readingMinutes: readingMinutes(post.wordCount),
    status,
    publishedAt: post.publishedAt,
    slugLocked: isPublic(post, now),
    nextStatuses: nextStatuses(status),
    deletable: canDelete(status),
    coverImage: hydrateCover(post, assets),
    ogImage: hydrateOg(post, assets),
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  }
}

function isPublic(post: PostSummary, now: Date) {
  return (
    post.firstPublishedAt !== null ||
    effectiveStatus(post.status, post.publishedAt, now) === 'published'
  )
}

/** A due scheduled post becomes published in storage on its next write. */
function settle(post: Post, now: Date): Post {
  if (effectiveStatus(post.status, post.publishedAt, now) !== 'published') {
    return post
  }
  return {
    ...post,
    status: 'published',
    firstPublishedAt: post.firstPublishedAt ?? post.publishedAt,
  }
}

/** Strictly later than `previous`, so the concurrency token always changes. */
function nextTimestamp(previous: string, now: Date) {
  const next = Math.max(now.getTime(), Date.parse(previous) + 1)
  return new Date(next).toISOString()
}

function render(content: unknown) {
  try {
    return renderPostContent(content ?? EMPTY_DOCUMENT)
  } catch (error) {
    if (error instanceof InvalidPostContent) {
      throw new BadRequestException(error.message)
    }
    throw error
  }
}

@Injectable()
export class PostsService {
  constructor(
    private readonly database: Database,
    private readonly posts: PostsRepository,
    private readonly assets: AssetsRepository,
    private readonly assetsService: AssetsService,
  ) {}

  list(filter?: PostStatus, pagination?: PostListPagination) {
    const now = new Date()
    const rows = this.posts.allSummaries()
    const counts = Object.fromEntries(
      POST_STATUSES.map((status) => [status, 0]),
    ) as Record<PostStatus, number>
    const visible: PostSummary[] = []
    for (const row of rows) {
      const status = effectiveStatus(row.status, row.publishedAt, now)
      counts[status] += 1
      if (!filter || status === filter) visible.push(row)
    }
    const page =
      pagination?.limit !== undefined
        ? visible.slice(
            pagination.offset ?? 0,
            (pagination.offset ?? 0) + pagination.limit,
          )
        : visible
    const mediaMap = this.loadMediaAssets(page)
    return {
      posts: page.map((post) => toAdminSummary(post, now, mediaMap)),
      counts,
    }
  }

  get(id: number) {
    const post = this.require(id)
    return toAdminPost(post, new Date(), this.loadMediaAssets([post]))
  }

  create(input: PostDraftInput) {
    const title = this.requireTitle(input.title)
    const content = render(input.content)
    const now = new Date()
    const nowIso = now.toISOString()

    const created = this.database.transaction(() => {
      const refs = this.validateAssetRefs(
        content.assetIds,
        input.coverAssetId,
        input.ogAssetId,
      )
      const slug = input.slug ?? this.availableSlug(slugify(title) || 'post')
      this.assertSlugFree(slug)
      const inserted = this.posts.insert({
        slug,
        title,
        excerpt: input.excerpt,
        content: content.json,
        html: content.html,
        wordCount: content.wordCount,
        status: 'draft',
        publishedAt: null,
        firstPublishedAt: null,
        coverAssetId: input.coverAssetId,
        coverAlt: input.coverAlt,
        ogAssetId: input.ogAssetId,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      this.assets.syncPostAssets(inserted.id, refs, nowIso)
      return inserted
    })
    return toAdminPost(created, now, this.loadMediaAssets([created]))
  }

  async update(id: number, input: PostUpdateInput) {
    const now = new Date()
    const nowIso = now.toISOString()
    const title = this.requireTitle(input.title)
    const content = render(input.content)

    const { saved, detachedAssetIds } = this.database.transaction(() => {
      const current = settle(this.require(id), now)
      const slug = input.slug ?? current.slug
      if (slug !== current.slug) {
        if (isPublic(current, now)) {
          throw new ConflictException(
            'The slug is locked because this post has been published.',
          )
        }
        this.assertSlugFree(slug, id)
      }
      const refs = this.validateAssetRefs(
        content.assetIds,
        input.coverAssetId,
        input.ogAssetId,
      )
      const updated = this.save(
        {
          ...current,
          title,
          slug,
          excerpt: input.excerpt,
          content: content.json,
          html: content.html,
          wordCount: content.wordCount,
          coverAssetId: input.coverAssetId,
          coverAlt: input.coverAlt,
          ogAssetId: input.ogAssetId,
        },
        input.updatedAt,
        now,
      )
      const detached = this.assets.syncPostAssets(updated.id, refs, nowIso)
      return { saved: updated, detachedAssetIds: detached }
    })
    await this.assetsService.purgeAssets(detachedAssetIds, now)
    return toAdminPost(saved, now, this.loadMediaAssets([saved]))
  }

  changeStatus(id: number, input: StatusChangeInput) {
    const now = new Date()
    const current = settle(this.require(id), now)
    if (!canTransition(current.status, input.status)) {
      throw new ConflictException(
        `A ${current.status} post cannot become ${input.status}.`,
      )
    }

    const saved = this.save(
      { ...current, ...this.statusFields(current, input, now) },
      input.updatedAt,
      now,
    )
    return toAdminPost(saved, now, this.loadMediaAssets([saved]))
  }

  async delete(id: number, updatedAt: string) {
    const now = new Date()
    const nowIso = now.toISOString()
    const releasedAssetIds = this.database.transaction(() => {
      const current = this.require(id)
      const status = effectiveStatus(current.status, current.publishedAt)
      if (!canDelete(status)) {
        throw new ConflictException(
          'Unpublish or archive this post before deleting it.',
        )
      }
      const attached = this.assets.assetIdsForPost(id)
      if (!this.posts.delete(id, updatedAt))
        throw new ConflictException(STALE_POST)
      return this.assets.releaseUnreferencedAssets(attached, nowIso)
    })
    await this.assetsService.purgeAssets(releasedAssetIds, now)
  }

  private validateAssetRefs(
    inlineIds: readonly string[],
    coverAssetId: string | null,
    ogAssetId: string | null,
  ): PostAssetRef[] {
    const refs: PostAssetRef[] = inlineIds.map((assetId) => ({
      assetId,
      role: 'inline',
    }))
    if (coverAssetId) refs.push({ assetId: coverAssetId, role: 'cover' })
    if (ogAssetId) refs.push({ assetId: ogAssetId, role: 'og' })
    if (refs.length === 0) return refs

    const found = this.assets.findMany(refs.map((ref) => ref.assetId))
    for (const ref of refs) {
      if (!found.has(ref.assetId)) {
        throw new BadRequestException(
          'One or more referenced assets do not exist.',
        )
      }
    }
    if (ogAssetId) {
      const ogAsset = found.get(ogAssetId)!
      if (!(OG_ASSET_MIME_TYPES as readonly string[]).includes(ogAsset.mimeType)) {
        throw new BadRequestException(
          'Social card (OG) images must be PNG or JPEG.',
        )
      }
    }
    return refs
  }

  private loadMediaAssets(posts: readonly PostSummary[]) {
    const ids: string[] = []
    for (const post of posts) {
      if (post.coverAssetId) ids.push(post.coverAssetId)
      if (post.ogAssetId) ids.push(post.ogAssetId)
    }
    return this.assets.findMany(ids)
  }

  private statusFields(
    current: Post,
    { status, publishAt }: StatusChangeInput,
    now: Date,
  ): Pick<Post, 'status' | 'publishedAt' | 'firstPublishedAt'> {
    if (status !== 'scheduled' && publishAt !== undefined) {
      throw new BadRequestException('Only scheduling takes a publish time.')
    }
    switch (status) {
      case 'scheduled':
        if (!publishAt || Date.parse(publishAt) <= now.getTime()) {
          throw new BadRequestException('Choose a publish time in the future.')
        }
        return {
          status,
          publishedAt: publishAt,
          firstPublishedAt: current.firstPublishedAt,
        }
      case 'published': {
        // Restoring an archived post keeps its original publish date.
        const publishedAt =
          current.status === 'archived' && current.publishedAt
            ? current.publishedAt
            : now.toISOString()
        return {
          status,
          publishedAt,
          firstPublishedAt: current.firstPublishedAt ?? publishedAt,
        }
      }
      case 'draft':
        return {
          status,
          publishedAt: null,
          firstPublishedAt: current.firstPublishedAt,
        }
      case 'archived':
        return {
          status,
          publishedAt: current.publishedAt,
          firstPublishedAt: current.firstPublishedAt,
        }
    }
  }

  private save(post: Post, expectedUpdatedAt: string, now: Date): Post {
    const saved = this.posts.update(
      { ...post, updatedAt: nextTimestamp(post.updatedAt, now) },
      expectedUpdatedAt,
    )
    if (!saved) throw new ConflictException(STALE_POST)
    return saved
  }

  private require(id: number) {
    const post = this.posts.find(id)
    if (!post) throw new NotFoundException('This post no longer exists.')
    return post
  }

  private requireTitle(title: string) {
    if (!title) throw new BadRequestException('Add a title.')
    return title
  }

  private assertSlugFree(slug: string, exceptId?: number) {
    if (this.posts.slugTaken(slug, exceptId)) {
      throw new ConflictException('Another post already uses this slug.')
    }
  }

  private availableSlug(base: string) {
    let slug = base
    for (let n = 2; this.posts.slugTaken(slug); n++) {
      const suffix = `-${n}`
      slug = `${base.slice(0, SLUG_MAX_LENGTH - suffix.length).replace(/-+$/, '')}${suffix}`
    }
    return slug
  }
}
