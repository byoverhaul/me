import { createHash } from 'node:crypto'
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod'
import { CmsConfig } from '../admin/cms-config'
import {
  ADMIN_POST_EDIT_PATH,
  POSTS_PAGE_DEFAULT_LIMIT,
  POSTS_PAGE_MAX_LIMIT,
  POSTS_PAGE_MIN_LIMIT,
} from '../common/constants'
import { Database } from '../database/database'
import { InvalidPostContent } from '../posts/post-content'
import {
  EXCERPT_MAX_LENGTH,
  parseDraft,
  parseUpdate,
  TITLE_MAX_LENGTH,
  updatedAtToken,
} from '../posts/post-input'
import {
  markdownToPostJson,
  postContentToMarkdown,
} from '../posts/post-markdown'
import { POST_STATUSES } from '../posts/post-status'
import { PostsService } from '../posts/posts.service'
import { isValidSlug, SLUG_MAX_LENGTH } from '../posts/slug'
import { IdempotencyRepository } from './idempotency.repository'

const SERVER_NAME = 'byoverhaul-blog'
const SERVER_VERSION = '1.0.0'
const IDEMPOTENCY_KEY_MAX_LENGTH = 128
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]+$/
const SLUG_DESCRIPTION = `URL slug: lowercase letters, numbers, and single hyphens, up to ${SLUG_MAX_LENGTH} characters.`

const INSTRUCTIONS = `Write drafts for the blog. You cannot publish, schedule, or delete posts: the owner reviews every draft and decides. After saving a draft, give the owner its reviewUrl.

Read one or two published posts first to match their voice.`

const title = z
  .string()
  .describe(
    `Post title, up to ${TITLE_MAX_LENGTH} characters. Do not repeat it in the body.`,
  )
const slug = z.string().describe(SLUG_DESCRIPTION)
const excerpt = z
  .string()
  .describe(`Plain-text summary, up to ${EXCERPT_MAX_LENGTH} characters.`)
const markdown = z
  .string()
  .describe(
    'Post body in Markdown. Use headings 2-4, paragraphs, lists, quotes, code blocks, links, bold, italic, strikethrough, and inline code. Tables, images, task lists, and HTML are rejected.',
  )
const id = z.number().int().positive().describe('Post ID.')

type AdminPost = ReturnType<PostsService['get']>

/** The blog as an agent sees it. Every write goes through `PostsService`. */
@Injectable()
export class BlogTools {
  private readonly logger = new Logger(BlogTools.name)

  constructor(
    private readonly posts: PostsService,
    private readonly config: CmsConfig,
    private readonly database: Database,
    private readonly idempotency: IdempotencyRepository,
  ) {}

  /** Requests are stateless, so each one gets its own server. */
  createServer() {
    const server = new McpServer(
      { name: SERVER_NAME, version: SERVER_VERSION },
      {
        capabilities: { tools: { listChanged: false } },
        instructions: INSTRUCTIONS,
      },
    )

    server.registerTool(
      'list_posts',
      {
        description:
          'List blog posts without their body, newest first. Use limit and offset to paginate.',
        inputSchema: z.object({
          status: z.enum(POST_STATUSES).optional(),
          limit: z
            .number()
            .int()
            .min(POSTS_PAGE_MIN_LIMIT)
            .max(POSTS_PAGE_MAX_LIMIT)
            .optional()
            .describe(
              `Maximum number of posts to return (default ${POSTS_PAGE_DEFAULT_LIMIT}, max ${POSTS_PAGE_MAX_LIMIT}).`,
            ),
          offset: z
            .number()
            .int()
            .min(0)
            .optional()
            .describe('Number of matching posts to skip (default 0).'),
        }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      ({ status, limit = POSTS_PAGE_DEFAULT_LIMIT, offset = 0 }) =>
        this.run('list_posts', () =>
          this.posts
            .list(status, { limit, offset })
            .posts.map(({ id, title, slug, excerpt, status, publishedAt }) => ({
              id,
              title,
              slug,
              excerpt,
              status,
              publishedAt,
            })),
        ),
    )

    server.registerTool(
      'get_post',
      {
        description:
          'Read one post with its body as Markdown. Call it before update_draft to get the current updatedAt.',
        inputSchema: z.object({ id }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      ({ id }) =>
        this.run('get_post', () => {
          const post = this.posts.get(id)
          const body = postContentToMarkdown(post.content)
          return {
            ...this.describe(post),
            markdown: body.markdown,
            bodyEditable: post.status === 'draft' && body.lossless,
          }
        }),
    )

    server.registerTool(
      'create_draft',
      {
        description:
          'Save a new post as a draft for the owner to review. It is not published.',
        inputSchema: z.object({
          title,
          markdown,
          excerpt: excerpt.optional(),
          slug: z
            .string()
            .optional()
            .describe(`${SLUG_DESCRIPTION} Made from the title when omitted.`),
          idempotencyKey: z
            .string()
            .optional()
            .describe(
              `Optional client key (up to ${IDEMPOTENCY_KEY_MAX_LENGTH} characters: letters, numbers, ., _, :, -) so retries return the same draft instead of creating a duplicate.`,
            ),
        }),
        annotations: {
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      (input) =>
        this.run('create_draft', () => this.describe(this.createDraft(input))),
    )

    server.registerTool(
      'update_draft',
      {
        description:
          'Change a draft. Omitted fields keep their value, and markdown replaces the whole body. Fails if the post is not a draft or changed since updatedAt; then read it again with get_post.',
        inputSchema: z.object({
          id,
          updatedAt: z
            .string()
            .describe('The updatedAt value from your latest read or save.'),
          title: title.optional(),
          markdown: markdown.optional(),
          excerpt: excerpt.optional(),
          slug: slug.optional(),
        }),
        annotations: {
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      (input) =>
        this.run('update_draft', async () =>
          this.describe(await this.updateDraft(input)),
        ),
    )

    return server
  }

  private createDraft({
    markdown,
    idempotencyKey,
    ...fields
  }: {
    title: string
    markdown: string
    excerpt?: string
    slug?: string
    idempotencyKey?: string
  }) {
    if (
      idempotencyKey !== undefined &&
      (idempotencyKey.length === 0 ||
        idempotencyKey.length > IDEMPOTENCY_KEY_MAX_LENGTH ||
        !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))
    ) {
      throw new BadRequestException(
        `idempotencyKey must use letters, numbers, ., _, :, or -, up to ${IDEMPOTENCY_KEY_MAX_LENGTH} characters.`,
      )
    }
    const draft = parseDraft(fields)
    if (idempotencyKey === undefined) {
      draft.content = markdownToPostJson(markdown)
      return this.posts.create(draft)
    }

    const requestHash = hashCreateDraftRequest({
      title: draft.title,
      slug: draft.slug,
      excerpt: draft.excerpt,
      markdown,
    })
    return this.database.transaction(() => {
      const existing = this.idempotency.find(idempotencyKey)
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new ConflictException(
            'This idempotencyKey was already used for a different draft.',
          )
        }
        return this.posts.get(existing.postId)
      }
      draft.content = markdownToPostJson(markdown)
      const created = this.posts.create(draft)
      this.idempotency.insert({
        key: idempotencyKey,
        postId: created.id,
        requestHash,
        createdAt: created.createdAt,
      })
      return created
    })
  }

  private updateDraft(input: {
    id: number
    updatedAt: string
    title?: string
    markdown?: string
    excerpt?: string
    slug?: string
  }) {
    if (input.slug !== undefined && !isValidSlug(input.slug)) {
      throw new BadRequestException(
        `Slug must use lowercase letters, numbers, and single hyphens, up to ${SLUG_MAX_LENGTH} characters.`,
      )
    }
    const updatedAt = updatedAtToken(input.updatedAt)

    // Runs without awaiting, and `updatedAt` guards the write, so the post
    // cannot be published between this check and the save.
    const current = this.posts.get(input.id)
    if (current.status !== 'draft') {
      throw new ConflictException(
        `Only drafts can be changed here, and this post is ${current.status}. Ask the owner to edit it.`,
      )
    }
    const parsed = parseUpdate({
      title: input.title ?? current.title,
      slug: input.slug ?? current.slug,
      excerpt: input.excerpt ?? current.excerpt,
      content: current.content,
      coverAssetId: current.coverImage?.id,
      coverAlt: current.coverImage?.alt,
      ogAssetId: current.ogImage?.id,
      updatedAt,
    })
    if (input.markdown !== undefined) {
      if (!postContentToMarkdown(current.content).lossless) {
        throw new ConflictException(
          'This draft has images or formatting that Markdown would lose. Ask the owner to edit its body.',
        )
      }
      parsed.content = markdownToPostJson(input.markdown)
    }
    return this.posts.update(input.id, parsed)
  }

  private describe(post: AdminPost) {
    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      status: post.status,
      slugLocked: post.slugLocked,
      wordCount: post.wordCount,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
      reviewUrl: `${this.config.origin}${ADMIN_POST_EDIT_PATH}?id=${post.id}`,
    }
  }

  /** Returns fixable problems to the agent and hides unexpected ones. */
  private async run(tool: string, action: () => object | Promise<object>) {
    try {
      const result = await action()
      this.logger.log(
        'id' in result ? `${tool} succeeded for post ${result.id}` : tool,
      )
      return text(JSON.stringify(result, null, 2))
    } catch (error) {
      if (
        error instanceof InvalidPostContent ||
        error instanceof HttpException
      ) {
        this.logger.warn(`${tool} rejected: ${error.message}`)
        return { ...text(error.message), isError: true }
      }
      this.logger.error(
        `${tool} failed`,
        error instanceof Error ? error.stack : String(error),
      )
      return { ...text('The CMS could not complete this.'), isError: true }
    }
  }
}

function hashCreateDraftRequest(input: {
  title: string
  slug?: string
  excerpt: string
  markdown: string
}) {
  return createHash('sha256')
    .update(
      JSON.stringify([
        input.title,
        input.slug ?? '',
        input.excerpt,
        input.markdown,
      ]),
    )
    .digest('hex')
}

function text(value: string) {
  return { content: [{ type: 'text' as const, text: value }] }
}
