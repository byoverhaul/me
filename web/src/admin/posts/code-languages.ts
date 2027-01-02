interface CodeLanguage {
  /** What a code block stores, and what follows ``` in Markdown. */
  value: string
  label: string
  /** Other names a fence or an AI draft may use for the same language. */
  aliases?: readonly string[]
}

/** Languages to pick for a code block. `lib/highlight.ts` can color them all. */
export const CODE_LANGUAGES: readonly CodeLanguage[] = [
  { value: 'bash', label: 'Bash', aliases: ['sh', 'zsh'] },
  { value: 'c', label: 'C' },
  { value: 'csharp', label: 'C#', aliases: ['cs', 'c#'] },
  { value: 'cpp', label: 'C++', aliases: ['c++'] },
  { value: 'css', label: 'CSS' },
  { value: 'diff', label: 'Diff', aliases: ['patch'] },
  { value: 'go', label: 'Go', aliases: ['golang'] },
  { value: 'graphql', label: 'GraphQL', aliases: ['gql'] },
  { value: 'html', label: 'HTML', aliases: ['xml', 'svg'] },
  { value: 'java', label: 'Java' },
  { value: 'js', label: 'JavaScript', aliases: ['javascript', 'jsx', 'mjs', 'cjs'] },
  { value: 'json', label: 'JSON', aliases: ['jsonc', 'json5'] },
  { value: 'kotlin', label: 'Kotlin', aliases: ['kt'] },
  { value: 'md', label: 'Markdown', aliases: ['markdown'] },
  { value: 'php', label: 'PHP' },
  { value: 'python', label: 'Python', aliases: ['py'] },
  { value: 'ruby', label: 'Ruby', aliases: ['rb'] },
  { value: 'rust', label: 'Rust', aliases: ['rs'] },
  { value: 'sql', label: 'SQL' },
  { value: 'swift', label: 'Swift' },
  { value: 'toml', label: 'TOML', aliases: ['ini'] },
  { value: 'ts', label: 'TypeScript', aliases: ['typescript', 'tsx', 'mts', 'cts'] },
  { value: 'yaml', label: 'YAML', aliases: ['yml'] },
]

/** The listed language that a code block's stored name stands for. */
export function findCodeLanguage(name: string) {
  const key = name.toLowerCase()
  return CODE_LANGUAGES.find(
    ({ value, aliases }) => value === key || aliases?.includes(key),
  )
}
