# Admin design: Enamel

The admin has its own look, separate from the public themes. It comes from green
speckled enamelware: a speckled deep green rail, a pale mint ground, white
sheets, and cobalt for the one main action on a page.

## Rules

- **Open on the work.** The home page starts with the last draft and the live
  design. Counts belong on the post filters, not in panels of their own.
- **One main action.** Each view has a single `.btn-primary`. In the editor,
  publishing leads for a draft and saving leads for every other status.
- **Writing first.** The title and text come before the address, excerpt, and
  status on every screen size.
- **Shape and colour.** Status plates differ by shape and always sit next to
  the status name.
- **Speckle stays behind.** Only the rail and sign-in page have it, and labels on
  the rail sit on solid enamel.

## Color

Tokens live in [`admin.css`](admin.css) as `light-dark()` pairs, so each colour
has one definition. The rail keeps its colour in both modes.

The admin follows the system until the owner picks light or dark in the profile
menu. The choice stays in the browser, and [`color-mode.js`](color-mode.js)
applies it before the first paint. Use the tokens or Tailwind's `dark:`, not
`prefers-color-scheme`, which ignores the choice.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--canvas` | `#eef4f0` | `#0c1914` | Page, quotes and code in a post |
| `--surface-1`, `--surface-2` | `#ffffff`, `#e2ede6` | `#14251e`, `#1f362c` | Sheets, hover and notices |
| `--ink`, `--ink-muted` | `#10271f`, `#48604f` | `#e8f2ec`, `#aec3b7` | Text |
| `--hairline`, `--hairline-strong` | `#d3e0d8`, `#7b9486` | `#274036`, `#6b8779` | Dividers, control borders |
| `--primary` | `#1d44b8` | `#a9bcff` | Main action, focus, scheduled |
| `--live` | `#0d5a43` | `#74d3a6` | Published posts, the live theme |
| `--danger` | `#b3261e` | `#ff9d94` | Errors, deleting |
| `--enamel`, `--on-enamel` | `#0b4a38`, `#ffffff` | same | Rail, selected filters and tools |

## Type

Figtree sets everything. JetBrains Mono is only for code inside a post. Sizes are
fixed: 1rem for body and controls, 1.125rem in the editor, 0.875rem for hints and
nothing smaller except the avatar initials.

## Components

- **Rail** ([`AdminSidebar.astro`](AdminSidebar.astro)): on the left from 48rem,
  a bottom bar on phones. The editor hides it on phones and offers a back link.
- **Button**: `button` or `.btn`, with `.btn-primary`, `.btn-quiet`, and
  `.btn-danger`. At least 2.75rem tall, except the toolbar with a mouse.
- **Status plate** (`.plate[data-status]`): dashed for draft, half for scheduled,
  full for published, a grey ring for archived.
- **Notice** (`.notice`, `.notice-error`): a message next to what caused it.
- **Theme picture** ([`appearance/previews`](appearance/previews)): a 1120 × 700
  WebP of a theme's home page, captured in a browser at 1280 × 800. A theme
  without one shows its name.

- **Inputs** ([`ui`](ui)): shadcn components, themed through the token names in
  `admin.css`. Use them for every field, and add more with
  `bunx --bun shadcn@latest add <name>` from `web/`. Controls are 2.75rem tall
  with 1rem text.
- **Code language picker** ([`language-picker.ts`](posts/language-picker.ts)): a
  native select beside the code block button. Outside a code block it reads
  "Language", and a choice starts one.
- **Code colors** ([`code-highlight.ts`](posts/code-highlight.ts)): a code block
  with a language is colored as the owner types. The `--syntax-*` tokens in
  `posts.css` keep at least 4.5:1 on `--canvas`. The colors are decorations, so
  they never reach the saved post.
- **Date time picker**
  ([`date-time-picker.tsx`](posts/date-time-picker.tsx)): a shadcn Calendar and
  time Input in the schedule panel. It loads when scheduling starts.
- **Color mode switch**: system, light, and dark in the profile menu.

## Motion

Motion shows where something came from or that an action worked. It never
delays input, and nothing loops.

| Token | Value | Use |
| --- | --- | --- |
| `--motion-fast` | 120ms | Leaving, pressing |
| `--motion-base` | 200ms | Panels, dialogs, notices |
| `--motion-slow` | 320ms | Sections arriving |
| `--curve-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entering and moving |
| `--curve-in` | `cubic-bezier(0.4, 0, 1, 1)` | Leaving |
| `--curve-spring` | `linear(…)`, 9% overshoot | A post status landing |

- **Between pages**: native cross-document view transitions. The old page fades
  off in 140ms, the rail stays, and its white marker slides for 280ms. On phones
  the bottom bar drops away for the editor.
- **Sections**: rise 0.75rem in reading order, at most 150ms apart, once their
  data is there. Loading messages wait 400ms, so a quick response shows none.
- **Lists**: [`motion.ts`](motion.ts) moves rows that stay and brings in new
  ones. Use it only when motion depends on measurements.
- **Status changes**: the plate lands like a stamp, and the live theme's check is
  drawn. These are the only flourishes.
- Animate `opacity`, `translate`, and `scale`. Fill `backwards`, not `forwards`,
  so a finished animation leaves no stacking context behind.
- **Reduced motion** sets `--shift`, `--shrink`, and `--press` to rest, which
  leaves short fades. Build travel from those tokens and it follows by itself.

## Constraints

- The admin CSP allows only same-origin files. Do not use inline styles or
  scripts, and import small assets with `no-inline`.
- Page names in `web/src/admin/` must differ from the theme page names, because
  the build finds admin scripts by file name.
- The CSP also blocks Astro's hydration scripts, so do not use `client:`
  directives. Astro renders shadcn components to static HTML, and a component
  that needs React mounts from the page's own script.
- For the same reason, avoid components that inject a `<style>` element, such as
  Radix Select and ScrollArea.
- `admin.css` declares the cascade layers. Keep page styles in
  `@layer components`, or they override every Tailwind utility.
