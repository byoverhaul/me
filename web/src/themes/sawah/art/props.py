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
