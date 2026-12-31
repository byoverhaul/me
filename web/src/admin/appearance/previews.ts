/**
 * Home page screenshots, one per theme id. A theme without one still works;
 * the admin shows its name instead. `no-inline` because the admin CSP blocks
 * `data:` images.
 */
const files = import.meta.glob<string>('./previews/*.webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
})

export function themePreview(id: string): string | undefined {
  return files[`./previews/${id}.webp`]
}
