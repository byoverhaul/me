# Design System: Cutaway

This document describes the `cutaway` site theme. [DESIGN.md](../../../../DESIGN.md)
covers the `terminal` theme and the admin.

**Idea:** a product is lifted apart into its real layers, so end-to-end
engineering is shown rather than claimed. The mood is dark, calm, and technical.

## Rules

- **Layers are facts.** `data/products.ts` restates what `web/src/data/projects.ts`
  says about each product. Never invent a layer to fill a plate.
- **One accent.** Cold blue marks the current choice, one path through each
  drawing, a role on the time scale, and the main action. Everything else is
  neutral grey, so the project screenshots supply the color.
- **Plates stand off the page.** Keep a clear lightness step from the ground to
  the plate face, and another to its lit edge, or the drawing sinks.
- **Dark first.** Dark is the default for every visitor. Light mode is their own
  choice, saved under the `theme` key.
- **No costume.** Sentence case, no monospace outside code, no labels above
  headings, no prompts or brackets.

## Color

Tokens live in `styles/theme.css`, each with a dark and a light value.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `--ground` | `#141516` | `#dcdddf` | Page |
| `--ground-lit` | `#2b2d30` | `#f7f7f8` | Light behind the hero drawing |
| `--plate-lit`, `--plate-shade` | `#4b4f54`, `#2d3033` | `#ffffff`, `#d3d5d8` | Plate faces |
| `--edge-lit`, `--edge-shade` | `#7b8188`, `#222427` | `#9da1a7`, `#7a7f86` | Plate thickness |
| `--line`, `--line-soft` | `#aab0b7`, `#3e4145` | `#565b62`, `#b9bcc0` | Drawing, rules |
| `--ink`, `--ink-muted` | `#f1f2f3`, `#c4c8cd` | `#17181a`, `#494d52` | Text |
| `--accent` | `#8fc7ff` | `#0b559c` | Accent text and actions |
| `--accent-fill` | `#6fb5fb` | `#2a7acb` | Accent shapes, never text |

Text pairs meet WCAG AA on the ground and on every plate face, in both modes.

Code is the one exception to the single accent. A block that names its language
is colored like an editor: `shared/syntax.css` maps the markup from
`lib/highlight.ts` to the `--syntax-*` tokens, with the blue accent on keywords
and muted tints for the rest. Each keeps at least 4.5:1 on `--plate-shade`.

## Type

Mona Sans, self-hosted, in one family. Headings are 600 with tight tracking; body
is 17px at 1.6. Sizes are the `--text-*` tokens. Avoid tabular numerals: this
font draws them as monospace.

## Components

- **Cutaway drawing** (`components/Cutaway.astro`): four tilted plates in one
  SVG. Each name in the layer list sits level with its plate's left corner, so
  keep the numbers in `Hero.astro` and `Cutaway.astro` in step.
- **Plate:** square corners, a lit top line, and a thick bottom edge. Featured
  projects and the contact panel use it.
- **Time scale:** the rule above each role is the full career; the accent marks when.
- **Action and text link:** one filled blue action per area, underlined links
  for the rest.

## Motion

A product is assembled from parts, so parts settle, lines draw from their start,
and plates come together. Every animation answers a load, a scroll, or a choice.
Nothing loops.

| Token | Value | Use |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Arriving |
| `--ease-in` | `cubic-bezier(0.7, 0, 0.84, 0)` | Leaving |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Moving on screen, cross-fades |
| `--quick` | 200ms | Hover and press |
| `--settle`, `--draw` | 700ms, 900ms | Parts, lines |
| `--step` | 70ms | Pause between neighbours |

- **Hero:** the product comes apart, then one request travels down the front edge
  and draws the route through each layer. Choosing another product closes the
  current one first. The chosen plate lifts 16 units and redraws its route.
- **Work:** screens light up from the top. Plates stack when a whole one fits the
  window, and covered plates sink back. A plate holding keyboard focus rises
  above the ones covering it.
- **Experience:** rules draw from the first year on, and each role grows when the
  line reaches its first month.
- **GitHub:** one clip uncovers the year from left to right. Never animate the
  days one by one.
- **Contact:** two plates close up underneath, answering the hero.
- **Navigation:** the section in view is underlined. Pages and color modes
  cross-fade while the header holds still.

Rules for new motion:

- For a section, add `data-reveal` (the element settles), `data-reveal="parts"`
  (its children settle in turn), or `data-reveal="own"` and style `[data-wait]`
  and `[data-in]` in the component. For the first view of a page, use the
  `arrive` class. Set `--i` to place an element in the order.
- Draw a rule with the `ruled` class; a border cannot draw itself.
- Hide waiting content only inside
  `@media screen and (prefers-reduced-motion: no-preference)`, and put
  `animation-timeline` behind `@supports`.
- Animate `transform`, its single properties, and `opacity`. A clip is fine for
  one element at a time.
- Reduced motion stops everything that travels and keeps short color and opacity
  changes. The page is complete without JavaScript and in print.

## Add a product to the hero

Add an entry with four layers to `data/products.ts`, and a drawing to
`components/PlateArt.astro` if none fits. The first layer shows the project's
screenshot. Every screenshot needs a WebP copy beside its PNG:

```sh
magick 1.png -resize '1440x>' -quality 82 1.webp
```
