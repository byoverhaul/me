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
