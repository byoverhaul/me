import { afterEach, describe, expect, test } from 'bun:test'
import {
  BlogUnavailable,
  blogPageHref,
  buildBlogPostingJsonLd,
  formatListDate,
  formatLongDate,
  getPost,
  isPostSlug,
  listPosts,
  listPostsPage,
  loadBlogIndex,
  loadBlogIndexPage,
  loadBlogPost,
  parsePageNumber,
  postSocialImage,
} from './blog'

const post = {
  slug: 'hello',
  title: 'Hello',
  excerpt: 'Hi',
  publishedAt: '2026-11-20T18:30:00.000Z',
  updatedAt: '2026-11-20T18:30:00.000Z',
  readingMinutes: 1,
}

function fakeFetch(status: number, body: unknown, seen: string[] = []) {
  return async (url: string) => {
    seen.push(url)
    return Response.json(body, { status })
  }
}

describe('blog client', () => {
  const previous = process.env.CMS_API_TARGET
  afterEach(() => {
    if (previous === undefined) delete process.env.CMS_API_TARGET
    else process.env.CMS_API_TARGET = previous
  })

  test('lists posts from the configured CMS', async () => {
    process.env.CMS_API_TARGET = 'http://api:3000'
    const seen: string[] = []
    expect(await listPosts(fakeFetch(200, { posts: [post] }, seen))).toEqual([post])
    expect(seen).toEqual(['http://api:3000/api/posts'])
  })

  test('returns undefined for a missing post and never fetches a bad slug', async () => {
    const seen: string[] = []
    expect(await getPost('hello', fakeFetch(404, {}, seen))).toBeUndefined()
    expect(await getPost('../admin', fakeFetch(200, post, seen))).toBeUndefined()
    expect(await getPost('Hello', fakeFetch(200, post, seen))).toBeUndefined()
    expect(seen).toHaveLength(1)
  })

  test('reports CMS failures as unavailable', async () => {
    expect(listPosts(fakeFetch(500, {}))).rejects.toBeInstanceOf(BlogUnavailable)
    expect(getPost('hello', fakeFetch(503, {}))).rejects.toBeInstanceOf(
      BlogUnavailable,
    )
    const offline = async () => {
      throw new TypeError('fetch failed')
    }
    expect(listPosts(offline)).rejects.toBeInstanceOf(BlogUnavailable)
  })

  test('treats malformed 200 CMS responses as unavailable', async () => {
    const invalidJson = async () => new Response('not-json', { status: 200 })
    expect(listPosts(invalidJson)).rejects.toBeInstanceOf(BlogUnavailable)
    expect(getPost('hello', invalidJson)).rejects.toBeInstanceOf(
      BlogUnavailable,
    )
    expect(listPosts(fakeFetch(200, { posts: 'wrong' }))).rejects.toBeInstanceOf(
      BlogUnavailable,
    )
    expect(
      listPosts(fakeFetch(200, { posts: [{ slug: 'only-slug' }] })),
    ).rejects.toBeInstanceOf(BlogUnavailable)
    expect(getPost('hello', fakeFetch(200, post))).rejects.toBeInstanceOf(
      BlogUnavailable,
    )
  })

  test('applies standard cache, 404, and 503 response headers for blog pages', async () => {
    const okResponse = { status: 200, headers: new Headers() }
    const listed = await loadBlogIndex(okResponse, fakeFetch(200, { posts: [post] }))
    expect(listed).toEqual([post])
    expect(okResponse.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(okResponse.headers.get('Content-Security-Policy')).toContain(
      "frame-ancestors 'none'",
    )
    expect(okResponse.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(okResponse.headers.get('X-Frame-Options')).toBe('DENY')

    const downResponse = { status: 200, headers: new Headers() }
    const failed = await loadBlogIndex(downResponse, fakeFetch(503, {}))
    expect(failed).toBeUndefined()
    expect(downResponse.status).toBe(503)
    expect(downResponse.headers.get('Cache-Control')).toBe('no-store')
    expect(downResponse.headers.get('Retry-After')).toBe('60')

    const missingResponse = { status: 200, headers: new Headers() }
    const missing = await loadBlogPost('hello', missingResponse, fakeFetch(404, {}))
    expect(missing).toEqual({ post: undefined, unavailable: false })
    expect(missingResponse.status).toBe(404)
    expect(missingResponse.headers.get('Cache-Control')).toBe('no-store')
    expect(missingResponse.headers.get('Retry-After')).toBeNull()

    const fullPost = { ...post, html: '<p>Hi</p>' }
    const postResponse = { status: 200, headers: new Headers() }
    const loaded = await loadBlogPost('hello', postResponse, fakeFetch(200, fullPost))
    expect(loaded).toEqual({ post: fullPost, unavailable: false })
    expect(postResponse.headers.get('Cache-Control')).toBe('public, max-age=60')

    const jsonLd = buildBlogPostingJsonLd(fullPost, {
      absoluteUrl: (path) => `https://byoverhaul.com/${path}`,
    })
    expect(jsonLd['@type']).toBe('BlogPosting')
    expect(jsonLd.url).toBe('https://byoverhaul.com/blog/hello/')
  })

  test('paginates public posts and formats page links', async () => {
    process.env.CMS_API_TARGET = 'http://api:3000'
    const seen: string[] = []
    expect(parsePageNumber(null)).toBe(1)
    expect(parsePageNumber('0')).toBe(1)
    expect(parsePageNumber('-2')).toBe(1)
    expect(parsePageNumber('abc')).toBe(1)
    expect(parsePageNumber('3')).toBe(3)
    expect(blogPageHref('/blog/', 1)).toBe('/blog/')
    expect(blogPageHref('/blog/', 2)).toBe('/blog/?page=2')

    const page = await listPostsPage(
      { page: 2, pageSize: 10 },
      fakeFetch(200, { posts: [post], total: 25 }, seen),
    )
    expect(seen).toEqual(['http://api:3000/api/posts?limit=10&offset=10'])
    expect(page).toEqual({
      posts: [post],
      total: 25,
      page: 2,
      totalPages: 3,
      hasPrev: true,
      hasNext: true,
    })

    const response = { status: 200, headers: new Headers() }
    const loaded = await loadBlogIndexPage(
      new URL('https://byoverhaul.com/blog/?page=2'),
      response,
      fakeFetch(200, { posts: [post], total: 21 }),
      20,
    )
    expect(loaded?.page).toBe(2)
    expect(loaded?.totalPages).toBe(2)
    expect(loaded?.hasPrev).toBe(true)
    expect(loaded?.hasNext).toBe(false)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=60')
  })

  test('validates slugs', () => {
    expect(isPostSlug('cutting-load-time-2')).toBe(true)
    for (const slug of [undefined, '', 'a--b', '-a', 'a/b', 'x'.repeat(81)]) {
      expect(isPostSlug(slug)).toBe(false)
    }
  })

  test('formats dates in the author’s time zone', () => {
    expect(formatListDate(post.publishedAt)).toBe('2026-11-21')
    expect(formatLongDate(post.publishedAt)).toBe('21 November 2026')
  })

  test('picks OG image over raster cover and ignores SVG covers for social cards', () => {
    expect(postSocialImage(post)).toBeUndefined()
    expect(
      postSocialImage({
        ...post,
        coverImage: {
          src: '/api/assets/1/content',
          alt: 'Diagram',
          mimeType: 'image/svg+xml',
          width: 1200,
          height: 600,
        },
      }),
    ).toBeUndefined()
    expect(
      postSocialImage({
        ...post,
        coverImage: {
          src: '/api/assets/2/content',
          alt: 'Cover PNG',
          mimeType: 'image/png',
          width: 1200,
          height: 600,
        },
      }),
    ).toEqual({
      image: '/api/assets/2/content',
      imageAlt: 'Cover PNG',
      imageType: 'image/png',
      imageWidth: 1200,
      imageHeight: 600,
    })
    expect(
      postSocialImage({
        ...post,
        coverImage: {
          src: '/api/assets/2/content',
          alt: 'Cover PNG',
          mimeType: 'image/png',
          width: 1200,
          height: 600,
        },
        ogImage: {
          src: '/api/assets/3/content',
          mimeType: 'image/png',
          width: 1200,
          height: 630,
        },
      }),
    ).toEqual({
      image: '/api/assets/3/content',
      imageAlt: 'Hello',
      imageType: 'image/png',
      imageWidth: 1200,
      imageHeight: 630,
    })
  })
})
