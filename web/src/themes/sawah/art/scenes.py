"""Snap the FLUX.2 paintings to the scene grid: 640 x 360 pixels, 64 colors.

    python scenes.py <day.png> <night.png>

Needs Pillow and NumPy. The prompts and seeds are in ../DESIGN.md. layers.py then
cuts the two pictures into layers.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

SIZE = (640, 360)
OUT = Path(__file__).parent


def snap(image: Image.Image) -> Image.Image:
    """Lamps cover few pixels, so warm colors get their own part of the palette."""
    pixels = np.asarray(image).astype(int)
    warm = pixels[..., 0] > pixels[..., 2] + 40
    result = np.empty_like(pixels, dtype=np.uint8)
    for mask, colors in ((warm, 24), (~warm, 40)):
        strip = Image.fromarray(pixels[mask][None].astype(np.uint8))
        palette = strip.quantize(colors, Image.Quantize.MAXCOVERAGE, kmeans=8)
        result[mask] = np.asarray(palette.convert("RGB"))[0]
    return Image.fromarray(result)


def moon(image: Image.Image) -> None:
    """FLUX paints the moon as a blob, so fill it with its glow and draw a crescent."""
    x, y = 169, 74
    glow = image.getpixel((x, y - 13))
    for dx in range(-16, 17):
        for dy in range(-12, 13):
            if sum(image.getpixel((x + dx, y + dy))) > sum(glow):
                image.putpixel((x + dx, y + dy), glow)
    layer = Image.new("RGBA", image.size)
    draw = ImageDraw.Draw(layer)
    draw.ellipse((x - 8, y - 8, x + 8, y + 8), fill="#f7edc0")
    draw.ellipse((x - 4, y - 11, x + 12, y + 5), fill=(0, 0, 0, 0))
    image.paste(layer, mask=layer)


day_path, night_path = sys.argv[1:]
day = Image.open(day_path).convert("RGB").resize(SIZE, Image.Resampling.BOX)
night = Image.open(night_path).convert("RGB").resize(SIZE, Image.Resampling.BOX)
night = night.point(lambda value: round(255 * (value / 255) ** 0.88))
moon(night)

for name, scene in (("day", day), ("night", night)):
    path = OUT / f"scene-{name}.webp"
    snapped = snap(scene)
    snapped.save(path, lossless=True, method=6)
    print(path.name, path.stat().st_size, "top row", snapped.getpixel((320, 0)))
