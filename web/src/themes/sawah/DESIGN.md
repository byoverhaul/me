# Design System: Sawah

This document describes the `sawah` site theme. [DESIGN.md](../../../../DESIGN.md)
covers the `terminal` theme and the admin.

**Idea:** a _sawah_ is a flooded rice paddy. The portfolio opens and closes in
the fields of East Java, drawn like a 16-bit game with a small blocky Rifki who
walks where you point. Light mode is the field in the morning; dark mode is the
same field at night. Between the two scenes the page is quiet and quick to scan.

## Rules

- **Play at the edges, read in the middle.** The hero, the terraces, and the
  contact scene are the game. Work, experience, and about use plain layouts with
  pixel details.
- **Sections meet at a terrace.** The page walks down the hillside, so no section
  ends in a straight line. See Seams.
- **One pixel grid.** `--px` is one art pixel. Frames, shadows, sprites, scenes,
  and offsets inside the art are whole multiples of it. Never scale art to any
  other size.
- **Pixel type is for display.** Headings, labels, and buttons only. Sentences,
  dates, and figures use Figtree.
- **Rice is progress.** It grows from seedling to harvest in Experience, down the
  page from one terrace to the next, and by day in the GitHub field. Gold means
  ripe: the current role, the busiest days.
- **The character only says true things.** `LINES` in `motion/walker.ts` restate
  facts from the site's data.

## Color

Tokens live in `styles/theme.css`, each with a day and a night value. Every
page follows the visitor's mode from top to bottom, the footer and the 404 page
included; nothing is fixed to one of them.

| Token | Day | Night | Use |
| --- | --- | --- | --- |
| `--paper`, `--field` | `#f4f3e1`, `#e4ead2` | `#06262e`, `#0c343d` | Page, alternate sections and tags |
| `--ink`, `--ink-muted` | `#12302e`, `#3f5a55` | `#f2efd8`, `#a9c4be` | Text |
| `--edge`, `--rule` | `#12302e`, `#bfcbad` | `#7fb0a6`, `#24505a` | Frames, dividers |
| `--action`, `--link` | `#1f6b4a` | `#ffc65c` | Buttons, links; text on it is `--on-action` |
| `--lamp` | `#ffc65c` | `#ffc65c` | Lamps and small lights |
| `--sky` | `#cef5db` | `#002837` | Above a scene |
| `--mist` | `#b4e6d4` | `#0f4450` | Haze over a terrace |
| `--glow-1` to `--glow-4` | field to `#e6f0cb` | field to `#032c39` | Sunrise or nightfall above the contact scene |

A visitor's system setting picks day or night until they use the switch, which
saves the choice under the `theme` key.

## Type

- **Pixelify Sans** is drawn on a grid of 0.09em. The `--type-*` sizes put its
  pixels on the page's grid, so pick one of them rather than a new size.
- **Sawah Pixel** holds two glyphs. In Pixelify Sans the B and the 5 read as an
  8, so `art/type.py` redraws them, and `--font-pixel` puts them first. Both
  fonts use the SIL Open Font License 1.1.
- **Figtree** sets everything people read.

## Components

- **Frame** (`.frame`): four shadows that leave the corner pixel out. It does not
  clip, so focus rings stay visible. Set `--fill` for another background.
- **Button** (`.button`, `.quiet`): the lower edge is a darker row of pixels, and
  it moves to the top while pressed.
- **Scene** (`.scene`): a 640 by 360 picture standing on its lower edge. The flat
  `--sky` fills the space above it.
- **Sprite** (`.sprite`): one 56 by 64 frame, picked with `--frame`.
- **Card:** a frame that holds one group. The contact card keeps its words off the
  stars. The About card says what is true today, beside the story. "Right now" reads the
  current role from `data/experience.ts`; the tools come from `data/skills.ts`.
- **Computer** (`components/Computer.astro`): an 80s desktop machine with the
  project's screenshot on its monitor. The large ones add a keyboard and the
  site's address. The monitor and the case stretch in the middle only, so their
  pixels stay square. Screenshots stay sharp; they are the evidence. A project
  without one shows its name at a prompt.
- **Project note** (`components/ProjectAbout.astro`): a native popover anchored to
  its "About" button, so reading about a project never moves the grid. Where
  anchor positioning is missing it opens in the middle of the window.

## Seams

- **Dither** (`components/Dither.astro`): a color that thins out in 4 by 4 ordered
  dots, the way 16-bit games drew a gradient. Use it instead of a smooth
  `linear-gradient`. The hero's grass thins out into the page this way.
- **Terrace** (`components/Terrace.astro`): a flooded strip between two sections.
  `stage` sets how ripe the rice is and `into` names the background below. A
  breeze runs through it. It overlaps the padding of the section above, so put
  nothing else there. The character wades along it as the page scrolls
  (`motion/wader.ts`), turning around at every terrace.
- **Horizon** (in `Contact.astro`): four dithers, one over the other, from the last
  field into the sky: sunrise by day, nightfall by night.

## Motion

Motion is stepped, like frames in a game. `--quick` answers a pointer or key in
two frames, and `--settle` brings content in over four that slow down. Use
`jump-start` for new steps, so the first frame shows at once.

What opens also closes: the menu, a project note, the speech bubble, and the
path marker leave the way they came, at the same speed or a little faster. Use
transitions with `@starting-style` for these, not keyframes, so a second press
turns them around halfway. Content that arrives on scroll stays, so it has no
exit.

The character
waits right of the middle (`--start` in the hero), facing the copy, and walks on
click or with the arrow keys. Egrets cross the day sky and fireflies
drift at night. Put anything that loops inside a `data-ambient` element, so
`motion/ambient.ts` pauses it while it is out of the window. The pause button in
the header stops every loop and saves the choice under the `motion` key. Reduced motion stops the animations and takes the character to
the chosen place at once.

In the sections between the scenes, motion plays once and then rests: a computer
powers on, a plant grows to its role's stage, the lamp flickers on, and the
GitHub field is planted from left to right. Without JavaScript the page is complete and the
character stands still.

## Add a project

Add it to `web/src/data/projects.ts`. `data/projects.ts` in this theme picks the
three large ones; every other project appears in "More work" on its own.

## Art

Everything in `assets/` can be made again from `art/`. Each script says what it
needs in its first lines.

- **Scenes:** two FLUX.2 pictures at 1536 by 864, snapped to 640 by 360 pixels by
  `scenes.py`.
  - Day, seed 21: "16-bit pixel art video game background, wide landscape of the
    East Java countryside in the morning: terraced green rice paddies filled with
    water reflecting the sky on both sides, one twin-peaked blue-green volcano in
    the far centre distance, coconut palms, banana trees, a small bamboo hut,
    red-tiled roof farmhouses, pale mint and cream morning sky with soft low mist
    and chunky clouds, very large empty sky in the upper half, flat wide grass
    path across the foreground, crisp square pixels, limited palette, no text, no
    people".
  - Night, an edit of the day picture, seed 42: "Repaint this exact same pixel art
    scene at night: deep blue-teal starry sky with a small moon in the upper left,
    warm yellow lamp light glowing in the windows of the farmhouses, moonlight on
    the paddy water. The bare dirt path across the foreground stays a dry dirt
    path with grass on both sides, lit softly by moonlight. Keep every shape,
    position and the framing identical. Crisp square pixels, no text, no people".
- **Character:** `character.py` builds it from voxels in Blender and renders each
  frame, then `pack.py` cleans the frames and packs a sheet per mode.
- **Terraces:** `terraces.py` draws the strips, three stages by eight frames.
- **Egrets, rice, and computers:** `props.py` draws them pixel by pixel.
