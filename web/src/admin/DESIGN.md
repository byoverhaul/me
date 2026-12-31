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

## Constraints

- The admin CSP allows only same-origin files. Do not use inline styles or
  scripts, and import small assets with `no-inline`.
- Page names in `web/src/admin/` must differ from the theme page names, because
  the build finds admin scripts by file name.
- Motion is limited to short hover changes and stops with reduced motion.
