# Design System: Sawah

This document describes the `sawah` site theme. [DESIGN.md](../../../../DESIGN.md)
covers the `terminal` theme and the admin.

**Idea:** a _sawah_ is a flooded rice paddy. The portfolio opens and closes in
the fields of East Java, drawn like a 16-bit game with a small blocky Rifki who
walks where you point. Light mode is the field in the morning; dark mode is the
same field at night. Between the two scenes the page is quiet and quick to scan.

## Rules

- **Play at the edges, read in the middle.** The hero, the terraces, and the
  contact scene are the game. Work, experience, skills, and about use plain layouts with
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
| `--glow-1` to `--glow-4` | paper to `#e6f0cb` | paper to `#032c39` | Sunrise or nightfall above the contact scene |
| `--code`, `--code-edge` | `#d6eedf`, `#4f8f86` | `#0b3a45`, `#4f8f8a` | Code in a post: the paddy's water, and the frame of a block |
| `--on-code`, `--code-inline` | `#12302e`, `#0b5563` | `#d9f0e4`, `#a5e3d0` | Text in a code block, code in a sentence |
| `--code-leaf` | `#1f6b4a` | `#93d48a` | Syntax: keywords, tags, added lines |
| `--code-rice` | `#7a5000` | `#ffc65c` | Syntax: strings |
| `--code-clay` | `#a03a1c` | `#ffab8c` | Syntax: numbers, types, variables, removed lines |
| `--code-water` | `#0b5563` | `#86d9ea` | Syntax: functions, properties |
| `--code-mist` | `#48645f` | `#9dbdb6` | Syntax: comments |

Every syntax color keeps at least 4.5:1 on `--code`. `lib/highlight.ts` marks up
a block on the server when the post names its language, as in ` ```ts `; a block
without one stays in `--on-code`. The language and copy bar on each block uses
`--code-mist`, over a line of `--code-edge`.

A visitor's system setting picks day or night until they use the switch, which
saves the choice under the `theme` key.

## Type

- **Pixelify Sans** is drawn on a grid of 0.09em. The `--type-*` sizes put its
  pixels on the page's grid, so pick one of them rather than a new size.
- **Sawah Pixel** holds three glyphs. In Pixelify Sans the B and the 5 read as
  an 8 and the C as an O, so `art/type.py` redraws them, and `--font-pixel` puts them first. Both
  fonts use the SIL Open Font License 1.1.
- **Figtree** sets everything people read.

## Components

- **Frame** (`.frame`): four shadows that leave the corner pixel out. It does not
  clip, so focus rings stay visible. Set `--fill` for another background.
- **Button** (`.button`, `.quiet`): the lower edge is a darker row of pixels, and
  it moves to the top while pressed.
- **Scene** (`.scene`): holds a **Field** (`components/Field.astro`), a 640 by 360
  picture standing on its lower edge. The flat `--sky` fills the space above it.
  The picture is six layers: sky, far clouds, near clouds, volcano, land, and
  one close palm.
- **Sprite** (`.sprite`): one 56 by 64 frame, picked with `--frame`.
- **Card:** a frame that holds one group. The contact card keeps its words off the
  stars. The About card says what is true today, beside the story. "Right now" reads the
  current role from `data/experience.ts`.
- **Slot** (in `Skills.astro`): one tool from `data/skills.ts`, framed like an item
  in a game's inventory. Its logo is 24 by 24 art pixels in `--link`, so
  every brand reads as one set. Its name uses Figtree, which stays easy to scan.
  A slot filled with `--action` is a tool that the current role in
  `data/experience.ts` names; it leads its group, and the line under the title says
  what the fill means.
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
  nothing else there. The character stays in the hero and the contact scene:
  he never follows the scroll.
- **Horizon** (in `Contact.astro`): four dithers, one over the other, from the last
  section into the sky: sunrise by day, nightfall by night.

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

The scenes have weather: clouds and mist drift, palms sway, and light glints on
the water. At night stars twinkle and now and then one falls. Every frame of the
palms is drawn on the pixel grid by `art/layers.py`; never rotate or skew a
sprite.

The layers also move apart with the scroll. `--depth` in `Field.astro` is how
many art pixels a layer lags behind the land, and it moves one whole pixel at a
time. In the hero the volcano sinks behind the trees as the page leaves; in the
contact scene it settles into place as the page arrives. This is a CSS scroll
timeline, so it needs no script, and a browser without them shows the picture
whole and still. The pause button and reduced motion turn the depth off too.
Text never moves apart from the page.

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
- **Layers:** `layers.py` cuts both pictures into the layers of a Field and draws
  the clouds, mist, and palm frames. Where a palm used to stand or the volcano
  was hidden it takes pixels from FLUX.2 plates, and it snaps them all to the
  scene's own colors. Every plate is an edit. The inputs are the two pictures in
  `art/` scaled to 1536 by 864 without smoothing (`in-day`, `in-night`), and two
  crops of the day one: `palm-ref` (90 by 110 at 490, 140, scaled by 10) and
  `cloud-ref` (240 by 130 at 0, 35, scaled by 6).

  | Plate | From | Size | Seed | Asks for |
  | --- | --- | --- | --- | --- |
  | `day-clear` | `in-day` | 1536 by 864 | 3 | No tall palms or banana trees, only low round bushes and sky behind |
  | `night-clear` | `in-night` | 1536 by 864 | 3 | The same at night |
  | `night-clear2` | `night-clear` | 1536 by 864 | 12 | The palms it missed, above the houses and at the far left |
  | `day-land` | `day-clear` | 1536 by 864 | 9 | Sky, clouds, and volcano as flat magenta #ff00ff |
  | `night-land` | `night-clear2` | 1536 by 864 | 9 | The same, with the moon and stars |
  | `day-volcano` | `in-day` | 1536 by 864 | 6 | The volcano alone, its base filling the lower half as haze, no clouds |
  | `night-volcano` | `in-night` | 1536 by 864 | 6 | The same, keeping the moon and stars |
  | `clouds` | `cloud-ref` | 1536 by 864 | 4 | Four separate long, low clouds on magenta |
  | `palm-a` | `palm-ref` | 1024 by 1536 | 17 | One very tall coconut palm, slender leaning trunk, on magenta |
  | `palm-b` | `palm-ref` | 1024 by 1280 | 8 | One banana palm, short curved trunk, on magenta |

  Each prompt also says to keep every other shape, color, and the framing
  identical, or to match the style and colors of the crop, with crisp square
  pixels.
- **Character:** `character.py` builds it from voxels in Blender and renders each
  frame, then `pack.py` cleans the frames and packs a sheet per mode.
- **Terraces:** `terraces.py` draws the strips, four stages by eight frames.
- **Skill logos:** `skills.py` snaps the Simple Icons logos to the grid and writes
  `data/skill-icons.json`. Run it after adding a skill; until then the new logo
  shows with smooth edges.
- **Egrets, rice, and computers:** `props.py` draws them pixel by pixel.
