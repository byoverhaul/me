"""Redraw the B, the 5, and the C of Pixelify Sans, which read as an 8 or an O.

    python type.py <pixelify-sans-latin-wght-normal.woff2>

Needs fonttools and brotli. The B gets a square left side, the 5 a flat
top, and the C an opening of three pixels instead of one. They all keep their weight axis. The rest of the text stays in Pixelify Sans:
theme.css puts this font first in --font-pixel. The license (OFL 1.1) and the
original copyright stay in the font's name table.
"""

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

OUT = Path(__file__).parent.parent / "assets" / "sawah-pixel.woff2"
LEFT, RIGHT = 60, 525
# Outline point -> its new place, and how far it moves from weight 400 to 700.
MOVES = {
    "B": {
        0: ((LEFT, -12), (1, 0)),
        1: ((LEFT, 78), (1, -4)),
        4: ((LEFT, 540), (1, 7)),
        5: ((LEFT, 631), (1, 0)),
    },
    # The ends stop where the ends of the S do.
    "C": {
        9: ((RIGHT, 440), (17, -24)),
        10: ((423, 440), (-9, -24)),
        15: ((423, 179), (-9, 32)),
        16: ((RIGHT, 179), (17, 32)),
    },
    "five": {
        14: ((LEFT, 540), (1, 12)),
        15: ((LEFT, 631), (1, 0)),
        16: ((RIGHT, 631), (17, 0)),
        17: ((RIGHT, 540), (17, -29)),
        18: ((RIGHT, 540), (17, -29)),
        19: ((RIGHT, 530), (17, -29)),
        20: ((423, 530), (17, -29)),
    },
}

font = TTFont(sys.argv[1])
for name, moves in MOVES.items():
    glyph = font["glyf"][name]
    deltas = font["gvar"].variations[name][0].coordinates
    for point, (place, delta) in moves.items():
        glyph.coordinates[point] = place
        deltas[point] = delta
    glyph.recalcBounds(font["glyf"])

for record in font["name"].names:
    if record.nameID in (1, 3, 4, 6, 16):
        record.string = "SawahPixel" if record.nameID == 6 else "Sawah Pixel"

options = Options()
options.flavor = "woff2"
options.name_IDs = ["*"]
options.layout_features = []
subsetter = Subsetter(options)
subsetter.populate(text="BC5")
subsetter.subset(font)
font.flavor = "woff2"
font.save(OUT)
print(OUT.name, OUT.stat().st_size, "bytes")
