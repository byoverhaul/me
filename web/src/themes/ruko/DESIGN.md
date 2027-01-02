# Design System: Ruko

This document describes the `ruko` site theme. [DESIGN.md](../../../../DESIGN.md)
covers the `terminal` theme and the admin.

**Idea:** a _ruko_ is an Indonesian shophouse. Most of Rifki's shipped work is
shops, so the portfolio is a street in East Java where every project is a
building. The rider on the scooter takes you to the one you point at. Light mode
is the street by day; dark mode is the same street at night with the shops open.

## Rules

- **The street is the navigation.** Each shop links to its project. Never add a
  building that is not a project; trees and food carts fill gaps.
- **Shops are facts.** `data/shops.ts` only restates what
  `web/src/data/projects.ts` says about a project.
- **Night is not a filter.** Every picture has a night version with its lamps on,
  and every color token has a night value named after the same thing.
- **Lamp yellow means light or action.** Use it for the main action, headlamps,
  lit windows, and the current role.
- **Real type on signs.** Signboards in the artwork are blank, and the name is
  HTML text over them.

## Color

Tokens live in `styles/theme.css`, each with a day and a night value.

| Token | Day | Night | Use |
| --- | --- | --- | --- |
| `--ground`, `--panel` | `#e3f4f1`, `#fbfffd` | `#15143f`, `#211f5a` | Page, cards |
| `--ink`, `--ink-muted` | `#12234a`, `#3c4c70` | `#fff4d6`, `#c9c7ec` | Text |
| `--lamp` | `#ffc22e` | `#ffcb45` | Actions, light; text on it is `--on-lamp` |
| `--sky`, `--sky-low` | `#2aa9c8`, `#fbf1cf` | `#0f0d43`, `#59257c` | Behind scenes |
| `--road`, `--kerb` | `#2c3a60`, `#c9bfa4` | `#0b0a2a`, `#38356f` | Experience, GitHub, footer |
| `--wall` | `#ffcb52` | `#33245f` | Skills |
| `--facade` | `#0f6a7c` | `#262262` | The contribution building |
| `--syntax-*` | `#8fd0f5` to `#ffd361` | Same | Code in a post, on `--road` |

The road is dark by day and by night, so both modes share one syntax palette,
with lamp yellow on keywords. `shared/syntax.css` maps the markup from
`lib/highlight.ts` to them, and each keeps at least 4.5:1 on `--road`.

A visitor's system setting picks day or night until they use the switch, which
saves the choice under the `theme` key.

## Type

- **Bungee** is a typeface for city signs. Use it for shop names and section
  titles only (`sign-type`, `section-title`).
- **Plus Jakarta Sans**, first drawn for the city of Jakarta, sets everything
  else.

## Components

- **Street** (`components/Street.astro`, `motion/street.ts`): a scrolling row of
  links. The rider follows the pointer, keyboard focus, scrolling, and the ride
  buttons. It works as plain links without JavaScript.
- **Shopfront:** a screenshot in a window under an awning in the building's own
  color. `--stripes` keeps the stripes whole.
- **Road:** the lane is the timeline, and the sticky lamp keeps to the middle of
  the window. Dates are road signs.
- **Sachets:** skills hang in strips (_renceng_), as in a corner shop.
- **Building:** one window per day of GitHub contributions, brighter with more.

## Motion

The rider is the one character that moves. The rest is a short settle on arrival,
an awning that stretches on hover, sachets that swing, and one cross-fade between
day and night. Reduced motion parks the rider at once and stops the rest.

## Add a project

A project in `web/src/data/projects.ts` needs a shop, or the build stops.

1. Generate the building with FLUX.2 on a flat magenta background: "Gouache and
   screen print illustration of a single narrow two-storey Indonesian shophouse
   (ruko), strict front elevation, straight-on orthographic view … a large
   completely blank cream signboard … No text, no letters, no people, no ground,
   no shadow."
2. Edit that picture into its night version: "Repaint this exact same
   illustration as a night scene. Keep every shape, position and the framing
   identical …".
3. Cut out both with the same mask and crop, 640px tall, and save them as
   `assets/shops/<id>.webp` and `assets/shops/<id>-night.webp`.
4. Add the shop to `data/shops.ts`. `board` is the blank signboard's left, top,
   width, and height in percent of the picture.
