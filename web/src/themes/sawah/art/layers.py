"""Cut the scenes into layers that move apart, and draw what moves in them.

    python layers.py <plates>

<plates> holds the FLUX.2 plates; ../DESIGN.md lists their prompts and seeds.
Needs Pillow, NumPy, and SciPy. Every pixel ends up in a color of its scene, so
the layers put together look like the picture they came from.
"""

import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = Path(__file__).parent
OUT = HERE.parent / "assets"
PLATES = Path(sys.argv[1])
WIDTH, HEIGHT = 640, 360
FRAMES = 8
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]])


def plate(name, size=(WIDTH, HEIGHT)):
    image = Image.open(PLATES / f"{name}.png").convert("RGB")
    return np.asarray(image.resize(size, Image.Resampling.BOX)).astype(int)


def nearest(pixels, colors):
    """The index of the closest color for every pixel."""
    flat = pixels.reshape(-1, 3)
    return ((flat[:, None] - colors[None]) ** 2).sum(2).argmin(1)


def snap(pixels, colors):
    return colors[nearest(pixels, colors)].reshape(pixels.shape)


def keyed(pixels, limit=45):
    """What is not the magenta background."""
    r, g, b = pixels[..., 0], pixels[..., 1], pixels[..., 2]
    return np.minimum(r, b) - g < limit


def save(name, pixels, mask=None):
    alpha = np.full(pixels.shape[:2], 255) if mask is None else mask * 255
    rgba = np.dstack([pixels, alpha]).astype(np.uint8)
    rgba[rgba[..., 3] == 0] = 0
    path = OUT / f"{name}.webp"
    Image.fromarray(rgba).save(path, lossless=True, method=6)
    print(path.name, rgba.shape[1], "x", rgba.shape[0], path.stat().st_size)


scene = {
    mode: np.asarray(Image.open(HERE / f"scene-{mode}.webp").convert("RGB")).astype(int)
    for mode in ("day", "night")
}
palette = {mode: np.unique(s.reshape(-1, 3), axis=0) for mode, s in scene.items()}


def biggest(mask):
    labels, _ = ndimage.label(mask)
    return labels == np.bincount(labels.ravel())[1:].argmax() + 1


for mode, picture in scene.items():
    colors = palette[mode]

    # The land: the shipped picture, with FLUX.2 pixels where palms used to stand.
    clear = snap(plate("day-clear" if mode == "day" else "night-clear2"), colors)
    land = picture.copy()
    land[:204] = clear[:204]
    land[204:286, 572:] = clear[204:286, 572:]
    land[204:216, 500:572] = clear[204:216, 500:572]
    mask = biggest(keyed(plate(f"{mode}-land")))
    mask[230:] = True
    save(f"land-{mode}", land, mask)

    # The volcano stands on haze, which shows when the land moves down first.
    alone = plate(f"{mode}-volcano")
    light = alone.sum(2)
    if mode == "day":
        mountain = light < 520
    else:
        top = np.array([light[y, :40].mean() for y in range(HEIGHT)])
        mountain = light < top[:, None] - 22
        mountain[:118] = False
        mountain[258:] = True
    mountain = ndimage.binary_opening(ndimage.binary_fill_holes(mountain))
    mountain = biggest(mountain)
    rock = np.unique(picture[125:185, 270:370].reshape(-1, 3), axis=0)
    slopes = snap(alone, rock)
    if mode == "day":
        # The shipped ridges are finer than the plate's; the rest is their haze.
        r, g, b = np.moveaxis(picture, 2, 0)
        own = biggest((b > r + 45) & (b >= g - 25) & (picture.sum(2) > 330) & mountain)
        own[196:] = False
        slopes[:] = np.median(picture[186:192][own[186:192]], axis=0)
        slopes[own] = picture[own]
    save(f"volcano-{mode}", slopes, mountain)

    # The page's flat --sky continues above the picture. The day sky is bare, so
    # the clouds can cross it; the night one keeps the moon and stars.
    if mode == "day":
        tones = np.array([[206, 245, 219], [238, 240, 216], [255, 246, 216]])
        level = np.clip((np.arange(HEIGHT) - 84) / 56, 0, 1.999)[:, None]
        order = (np.tile(BAYER, (HEIGHT // 4, WIDTH // 4)) + 0.5) / 16
        # Each tone holds for a while before it thins out into the next.
        part = np.clip((level % 1 - 0.5) * 2, 0, 1)
        save("sky-day", tones[level.astype(int) + (part > order)])
        continue
    # It runs on behind the volcano.
    sky = alone.copy()
    hidden = ndimage.binary_dilation(mountain, iterations=2)
    for y in range(HEIGHT):
        seen = sky[y][~hidden[y]]
        sky[y][hidden[y]] = np.median(seen, axis=0) if len(seen) else sky[y - 1, 0]
    rest = np.array([0, 40, 55])
    weight = np.clip(1 - np.arange(HEIGHT) / 150, 0, 1)[:, None, None]
    base = np.median(sky[:6].reshape(-1, 3), axis=0)
    air = np.unique(picture[:118].reshape(-1, 3), axis=0)
    save("sky-night", snap(sky + (rest - base) * weight, np.vstack([air, rest])))


# What a daytime color turns into at night, read from the two pictures.
def nightfall(colors, area):
    day, night = (scene[mode][area].reshape(-1, 3) for mode in ("day", "night"))
    index = nearest(day, colors)
    return np.array(
        [
            np.median(night[index == i], axis=0) if (index == i).any() else c * 0.25
            for i, c in enumerate(colors)
        ]
    ).astype(int)


TREES = (slice(120, 215), slice(480, 640))
tree_colors = np.unique(scene["day"][TREES].reshape(-1, 3), axis=0)
r, g, b = tree_colors.T
tree_colors = tree_colors[(g > b - 6) & (tree_colors.sum(1) < 420)]
tree_night = nightfall(tree_colors, TREES)


def sway(pixels, mask, reach):
    """The trunk bends from its base and the leaves nod a beat later."""
    height, width = mask.shape
    pad = reach + 3
    pixels = np.pad(pixels, ((pad, 0), (pad, pad), (0, 0)))
    mask = np.pad(mask, ((pad, 0), (pad, pad)))
    height, width = mask.shape
    ys, xs = np.mgrid[:height, :width]
    up = 1 - ys / (height - 1)
    heart = np.average(xs[: height // 3], weights=mask[: height // 3])
    out = np.abs(xs - heart) / (width / 2)
    crown = ys < height * 0.6
    frames = []
    for frame in range(FRAMES):
        turn = 2 * math.pi * frame / FRAMES
        dx = np.rint(reach * math.sin(turn) * up**1.6).astype(int)
        dy = np.rint(reach * 0.7 * np.sin(turn - 1 - out) * out**1.5 * crown).astype(int)
        y, x = np.clip(ys - dy, 0, height - 1), np.clip(xs - dx, 0, width - 1)
        frames.append((pixels[y, x], mask[y, x]))
    return (np.hstack([f[0] for f in frames]), np.hstack([f[1] for f in frames]))


# The far palms keep the size of the ones they replace; one stands up close.
for name, source, tall, reach in (
    ("palm", "palm-b", 92, 2),
    ("palm-near", "palm-a", 196, 4),
):
    image = Image.open(PLATES / f"{source}.png").convert("RGB")
    whole = keyed(np.asarray(image).astype(int))
    ys, xs = np.nonzero(biggest(ndimage.binary_closing(whole, iterations=9)))
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    size = (round(tall * (box[2] - box[0]) / (box[3] - box[1])), tall)
    small = np.asarray(image.crop(box).resize(size, Image.Resampling.BOX)).astype(int)
    mask = keyed(small, 4)
    mask |= ndimage.binary_fill_holes(mask) & ndimage.binary_closing(mask, iterations=2)
    mask &= biggest(ndimage.binary_dilation(mask))
    frames, masks = sway(small, mask, reach)
    index = nearest(frames, tree_colors)
    # The key leaves a red edge on the leaves, so the crown takes greens only.
    leaves = np.flatnonzero(tree_colors[:, 1] > tree_colors[:, 0])
    crown = np.arange(len(masks)) < len(masks) * 0.4
    green = leaves[nearest(frames, tree_colors[leaves])].reshape(masks.shape)
    index = np.where(crown[:, None], green, index.reshape(masks.shape)).ravel()
    save(f"{name}-day", tree_colors[index].reshape(frames.shape), masks)
    save(f"{name}-night", tree_night[index].reshape(frames.shape), masks)

# Clouds: two strips that repeat every 640 pixels, the far one paler and lower.
puffs = plate("clouds", (256, 144))
labels, count = ndimage.label(ndimage.binary_opening(keyed(puffs)))
found = []
for slices in ndimage.find_objects(labels):
    if (slices[1].stop - slices[1].start) > 30:
        found.append((puffs[slices], keyed(puffs[slices])))
found.sort(key=lambda puff: -puff[1].sum())
print("clouds", [puff[1].shape for puff in found])
TONES = {
    # Lit top, shaded underside.
    "clouds": {"day": ("#fff6d8", "#eef0d8"), "night": ("#1a5262", "#134553")},
    "clouds-far": {"day": ("#f3f4d9", "#e4f2d8"), "night": ("#104252", "#0c3a49")},
}
SPOTS = {
    "clouds": ((0, 20, 34), (3, 230, 4), (2, 400, 46)),
    "clouds-far": ((3, 60, 20), (1, 200, 0), (3, 380, 26), (2, 505, 6)),
}
for name, tones in TONES.items():
    for mode, pair in tones.items():
        lit, shade = (np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)]) for c in pair)
        strip = np.zeros((100, WIDTH, 3), int)
        mask = np.zeros((100, WIDTH), bool)
        for which, x, y in SPOTS[name]:
            pixels, shape = found[which]
            if name == "clouds-far":
                pixels, shape = pixels[::2, ::2], shape[::2, ::2]
            rows, columns = shape.shape
            # The plates shade too softly, so the underside is drawn from the shape.
            depth = np.cumsum(shape, axis=0) / np.maximum(shape.sum(0), 1)
            wave = 0.55 + 0.12 * np.sin(np.arange(columns) / 5.0)
            tone = np.where((depth > wave)[..., None], shade, lit)
            strip[y : y + rows, x : x + columns][shape] = tone[shape]
            mask[y : y + rows, x : x + columns] |= shape
        save(f"{name}-{mode}", strip, mask)

# Mist: a tile of long flat streaks that repeats every 320 pixels.
columns, rows = 320, 40
random = np.random.default_rng(5)
mist = np.zeros((rows, columns), bool)
for _ in range(46):
    row = int(np.clip(random.normal(rows / 2, rows / 5), 1, rows - 3))
    length = int(random.uniform(30, 120))
    start = int(random.uniform(0, columns))
    for line, inset in ((0, 0), (1, int(random.uniform(4, 14)))):
        reach = np.arange(start + inset, start + length - inset) % columns
        mist[row + line, reach] = True
save("mist", np.full((rows, columns, 3), 255), mist)
