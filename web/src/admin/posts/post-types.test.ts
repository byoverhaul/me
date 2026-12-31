import { describe, expect, test } from 'bun:test'
import { postActivity, type AdminPostSummary } from './post-types'

const now = new Date(2026, 11, 31, 10, 0)
const at = (...date: [number, number, number, number, number]) =>
  new Date(...date).toISOString()

function post(fields: Partial<AdminPostSummary>) {
  return {
    status: 'draft',
    publishedAt: null,
    updatedAt: at(2026, 11, 31, 8, 40),
    ...fields,
  } as AdminPostSummary
}

describe('postActivity', () => {
  test('describes a draft by its last edit', () => {
    const { label, iso } = postActivity(post({}), now)
    expect(label).toStartWith('Edited today, ')
    expect(iso).toBe(at(2026, 11, 31, 8, 40))
  })

  test('describes a scheduled post by its publish time', () => {
    const publishedAt = at(2027, 0, 5, 9, 0)
    const { label, iso } = postActivity(
      post({ status: 'scheduled', publishedAt }),
      now,
    )
    expect(label).toStartWith('Goes live ')
    expect(label).toContain('2027')
    expect(iso).toBe(publishedAt)
  })

  test('leaves the year out for dates in the current year', () => {
    const { label } = postActivity(
      post({ status: 'published', publishedAt: at(2026, 11, 23, 9, 0) }),
      now,
    )
    expect(label).toStartWith('Published ')
    expect(label).not.toContain('2026')
  })

  test('describes an archived post by its last change', () => {
    const { label } = postActivity(
      post({ status: 'archived', publishedAt: at(2026, 0, 2, 9, 0) }),
      now,
    )
    expect(label).toStartWith('Updated today')
  })
})
