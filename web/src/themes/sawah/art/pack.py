"""Clean the rendered frames, outline them, and pack one sheet per mode.

    python pack.py <folder of frames>

Needs Pillow and NumPy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).parent.parent / "assets"
NEIGHBORS = ((0, 1), (0, -1), (1, 0), (-1, 0))


def around(mask):
    """How many of its four neighbors each pixel has in the mask."""
    return sum(np.roll(mask, step, axis=(0, 1)).astype(int) for step in NEIGHBORS)


def clean(frame):
    """Drop pixels that hang on by one side, which flicker between frames."""
    solid = frame[..., 3] > 127
    solid &= around(solid) > 1
    frame[..., 3] = np.where(solid, 255, 0)
    return frame


def outline(frame, color):
    solid = frame[..., 3] > 0
    frame[~solid & (around(solid) > 0)] = (*color, 255)
    frame[frame[..., 3] == 0] = 0
    return frame


frames = sorted(Path(sys.argv[1]).glob("*.png"), key=lambda p: int(p.stem.split("-")[0]))
day = np.concatenate([clean(np.array(Image.open(p).convert("RGBA"))) for p in frames], axis=1)
night = day.copy()
# Moonlight: less red, then a cool rim so black clothes stand out from the dark.
night[..., :3] = night[..., :3] * (0.7, 0.8, 0.86)

for name, sheet, rim in (("day", day, (18, 32, 38)), ("night", night, (74, 138, 138))):
    path = OUT / f"rifki-{name}.webp"
    Image.fromarray(outline(sheet, rim)).save(path, lossless=True, method=6, exact=False)
    print(path.name, sheet.shape[1], "x", sheet.shape[0], path.stat().st_size, "bytes")
