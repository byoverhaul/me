"""Draw the small props pixel by pixel and pack them into sheets.

    python props.py

Needs Pillow. Each character below is one pixel; a space is transparent.
"""

from pathlib import Path

from PIL import Image

OUT = Path(__file__).parent.parent / "assets"


def sheet(name, colors, frames):
    width, height = len(frames[0][0]), len(frames[0])
    image = Image.new("RGBA", (width * len(frames), height))
    for index, rows in enumerate(frames):
        for y, row in enumerate(rows):
            assert len(row) == width, (name, index, y, len(row))
            for x, key in enumerate(row):
                if key != " ":
                    image.putpixel((index * width + x, y), Image.new("RGB", (1, 1), colors[key]).getpixel((0, 0)))
    path = OUT / f"{name}.webp"
    image.save(path, lossless=True, method=6)
    print(path.name, image.size, path.stat().st_size, "bytes")


# Kuntul, the white egrets that follow the plough.
sheet(
    "egret",
    {"w": "#ffffff", "g": "#7fa6a8", "b": "#d98a2b"},
    [
        [
            "      gg        ",
            "      gwg       ",
            "      gwwg      ",
            "      gwwwg     ",
            "       gwwwg    ",
            " ggg   gwwwwgg  ",
            "gggwwwwwwwwwwwbb",
            "   ggwwwwwwwgg  ",
            "      gggggg    ",
            "                ",
        ],
        [
            "                ",
            "                ",
            "                ",
            "                ",
            "            gg  ",
            " ggg   gggggwwg ",
            "gggwwwwwwwwwwwbb",
            "   gwwwwwwwggg  ",
            "     gwwwwg     ",
            "      gwwg      ",
        ],
    ],
)


# Rice from seedling to harvest, one 24 x 24 frame per role in Experience.
RICE = {
    "stem": "#2f7d3b",
    "lit": "#6fb64a",
    "dark": "#1d5a35",
    "ripe": "#c99a2e",
    "grain": "#ffc65c",
    "husk": "#a86a1f",
    "water": "#5cc3cf",
    "shine": "#b9edf0",
    "mud": "#6b4a2f",
}
# (height, blades on each side, how far they lean, ripe blades, grains per ear)
STAGES = [(6, 1, 2, 0, 0), (9, 2, 4, 0, 0), (13, 3, 6, 0, 0), (16, 4, 8, 0, 0), (18, 4, 8, 0, 3), (18, 4, 7, 1, 6)]


def rice():
    size, base = 24, 20
    image = Image.new("RGBA", (size * len(STAGES), size))

    def dot(frame, x, y, key):
        if 0 <= x < size and 0 <= y < size:
            image.putpixel((frame * size + x, y), Image.new("RGBA", (1, 1), RICE[key]).getpixel((0, 0)))

    for frame, (height, blades, lean, ripe, grains) in enumerate(STAGES):
        for x in range(1, size - 1):
            dot(frame, x, base, "shine" if x % 7 in (2, 3) else "water")
            dot(frame, x, base + 1, "water")
            dot(frame, x, base + 2, "mud")
        for side in (-1, 1):
            for blade in range(blades, -1, -1):
                reach = lean * blade / blades
                tall = height * (1 - 0.35 * (blade / blades) ** 2)
                color = ("ripe" if blade % 2 else "lit") if ripe else ("stem", "lit", "dark")[(blade + (side > 0)) % 3]
                for step in range(round(tall)):
                    t = step / tall
                    dot(frame, round(11.5 + side * (0.5 + reach * t * t)), base - 1 - step, color)
                # The ear hangs from the tip of every other blade.
                if grains and blade % 2 == 0:
                    tip_x = round(11.5 + side * (0.5 + reach))
                    tip_y = base - round(tall)
                    for grain in range(grains):
                        x = tip_x + side * min(grain, 2)
                        y = tip_y + max(0, grain - 1)
                        dot(frame, x, y, "grain" if ripe or grain % 2 else "lit")
                        if ripe and grain > 1:
                            dot(frame, x - side, y, "husk" if grain % 2 else "grain")
    path = OUT / "rice.webp"
    image.save(path, lossless=True, method=6)
    print(path.name, image.size, path.stat().st_size, "bytes")


rice()


# An 80s desktop computer in three parts, for day and night. Computer.astro
# stretches the monitor and the case between their ends, so everything in the
# middle of those two has to be plain.
COMPUTER = {
    "day": {"edge": "#12302e", "lit": "#f3ecd6", "base": "#ddd3b8", "low": "#b9ac8a", "dark": "#7d7259", "slot": "#2b2f2c", "led": "#3fae5a"},
    "night": {"edge": "#04191f", "lit": "#c3c3ad", "base": "#9fa08c", "low": "#74796b", "dark": "#474f4a", "slot": "#10201f", "led": "#8dff7a"},
}


def computer(mode):
    colors = COMPUTER[mode]

    def part(name, width, height, boxes, cut):
        image = Image.new("RGBA", (width, height))
        for x0, y0, x1, y1, key in boxes:
            color = (0, 0, 0, 0) if key is None else colors[key]
            image.paste(Image.new("RGBA", (x1 - x0, y1 - y0), color), (x0, y0))
        # Corners step in, one row per number.
        for row, inset in enumerate(cut):
            for y in (row, height - 1 - row):
                for x in (*range(inset), *range(width - inset, width)):
                    image.putpixel((x, y), (0, 0, 0, 0))
        path = OUT / f"{name}-{mode}.webp"
        image.save(path, lossless=True, method=6)
        print(path.name, image.size, path.stat().st_size, "bytes")

    # Bezels: 7 above, 8 beside, 15 below. The ends are 28 wide.
    part("monitor", 64, 40, [
        (0, 0, 64, 40, "edge"),
        (2, 0, 62, 1, "edge"),
        (1, 1, 63, 39, "base"),
        (1, 1, 62, 3, "lit"),
        (1, 1, 2, 38, "lit"),
        (62, 2, 63, 39, "low"),
        (1, 37, 63, 39, "low"),
        # The recess around the glass.
        (6, 5, 58, 27, "low"),
        (7, 6, 58, 27, "lit"),
        (7, 6, 57, 26, "slot"),
        # Power light and two dials.
        (55, 31, 58, 33, "led"),
        (47, 30, 51, 34, "dark"),
        (48, 31, 50, 32, "lit"),
        (41, 30, 45, 34, "dark"),
        (42, 31, 44, 32, "lit"),
        (1, 1, 2, 2, "edge"), (62, 1, 63, 2, "edge"),
        (1, 38, 2, 39, "edge"), (62, 38, 63, 39, "edge"),
    ], [2, 1])
    # Vents on the left, a floppy drive on the right.
    part("case", 72, 18, [
        (0, 0, 72, 18, "edge"),
        (1, 1, 71, 17, "base"),
        (1, 1, 71, 2, "lit"),
        (1, 15, 71, 17, "low"),
        *[(5 + step * 3, 5, 6 + step * 3, 12, "dark") for step in range(6)],
        (38, 4, 66, 13, "low"),
        (39, 5, 66, 13, "lit"),
        (39, 5, 65, 12, "base"),
        (41, 7, 63, 9, "slot"),
        (49, 6, 55, 10, "dark"),
        (41, 10, 43, 11, "led"),
    ], [1])
    keys = [(4 + column * 4 + row % 2, 3 + row * 3, 7 + column * 4 + row % 2, 5 + row * 3, "lit") for row in range(3) for column in range(22)]
    part("keyboard", 98, 17, [
        (0, 0, 98, 17, "edge"),
        (1, 1, 97, 16, "base"),
        (1, 14, 97, 16, "low"),
        (3, 2, 95, 13, "dark"),
        *keys,
        (28, 11, 66, 13, "lit"),
    ], [1])


computer("day")
computer("night")
