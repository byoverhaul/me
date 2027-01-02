import { describe, expect, test } from 'bun:test'
import hljs from 'highlight.js/lib/common'
import { CODE_LANGUAGES, findCodeLanguage } from './code-languages'

describe('code languages', () => {
  test('the public highlighter knows every choice by all its names', () => {
    for (const { value, aliases = [] } of CODE_LANGUAGES) {
      const language = hljs.getLanguage(value)
      expect(language, value).toBeDefined()
      for (const alias of aliases) {
        expect(hljs.getLanguage(alias), alias).toBe(language)
      }
    }
  })

  test('a name leads to one language', () => {
    const names = CODE_LANGUAGES.flatMap(({ value, aliases = [] }) => [value, ...aliases])
    expect(new Set(names).size).toBe(names.length)
    expect(findCodeLanguage('TypeScript')?.value).toBe('ts')
    expect(findCodeLanguage('astro')).toBeUndefined()
  })
})
