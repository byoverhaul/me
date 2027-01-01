"""Snap the logos in data/skills.ts to the pixel grid, 24 by 24 pixels each.

    python skills.py

Needs Pillow and rsvg-convert. Run it after adding a skill. Simple Icons draws
every logo on a 24 unit grid, so one unit becomes one art pixel. The result is
one SVG path per logo, keyed by its Simple Icons slug.
"""

import json
import re
import subprocess
from io import BytesIO
from pathlib import Path

from PIL import Image

THEME = Path(__file__).resolve().parent.parent
WEB = THEME.parent.parent.parent
ICONS = WEB / "node_modules" / "simple-icons" / "icons"
OUT = THEME / "data" / "skill-icons.json"
SIZE, SCALE = 24, 8
# How much of a pixel the logo must cover, out of 255. Thin lines need less.
COVER = 100
COVER_FOR = {"docker": 140, "go": 64, "postgresql": 76, "tailwindcss": 120}
# Logos made of lines too thin for any cover, drawn by hand as their lettering.
DRAWN = {
    "mysql": [
        "........................",
        "##....##................",
        "###..###................",
        "########................",
        "##.##.##.##..##.........",
        "##....##.##..##.........",
        "##....##.##..##.........",
        "##....##.##..##.........",
        "##....##..#####.........",
        "##....##.....##.........",
        ".........##..##.........",
        "..........####..........",
        "........................",
        ".#####...#####..##......",
        "##...##.##...##.##......",
        "##......##...##.##......",
        "##......##...##.##......",
        ".#####..##...##.##......",
        ".....##.##...##.##......",
        ".....##.##.####.##......",
        "##...##.##..##..#######.",
        ".#####...###.##.#######.",
        "........................",
        "........................",
    ],
}


def pixels(slug):
    if slug in DRAWN:
        return DRAWN[slug]
    side = str(SIZE * SCALE)
    png = subprocess.run(
        ["rsvg-convert", "-w", side, "-h", side, ICONS / f"{slug}.svg"],
        capture_output=True,
        check=True,
    ).stdout
    alpha = Image.open(BytesIO(png)).getchannel("A").resize((SIZE, SIZE), Image.Resampling.BOX)
    cover = COVER_FOR.get(slug, COVER)
    return ["".join("#" if alpha.getpixel((x, y)) >= cover else "." for x in range(SIZE)) for y in range(SIZE)]


def path(rows):
    return "".join(
        f"M{run.start()} {y}h{len(run[0])}v1h-{len(run[0])}z" for y, row in enumerate(rows) for run in re.finditer("#+", row)
    )


source = (WEB / "src" / "data" / "skills.ts").read_text()
slugs = [name.lower() for name in re.findall(r"icon: si(\w+)", source)]
OUT.write_text(json.dumps({slug: path(pixels(slug)) for slug in sorted(slugs)}, indent=2) + "\n")
print(OUT.name, len(slugs), "logos,", OUT.stat().st_size, "bytes")
