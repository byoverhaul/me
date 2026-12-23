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

- The hero product comes apart once, and again when another is chosen.
- The chosen plate lifts 16 units.
- The drawing closes as it scrolls away, where scroll timelines are supported.
- Project plates stack while scrolling when a whole plate fits the window. A plate
  holding keyboard focus rises above the ones covering it.
- Reduced motion turns all of it off. The page is complete without JavaScript.

## Add a product to the hero

Add an entry with four layers to `data/products.ts`, and a drawing to
`components/PlateArt.astro` if none fits. The first layer shows the project's
screenshot. Every screenshot needs a WebP copy beside its PNG:

```sh
magick 1.png -resize '1440x>' -quality 82 1.webp
```
