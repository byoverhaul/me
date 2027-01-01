"""Draw the flooded strips between sections and pack one sheet per mode.

    python terraces.py

Needs Pillow. A strip repeats every 128 pixels. Each sheet stacks four stages
of rice, seedling to ripe, with eight frames of a breeze moving through each.
"""

from math import pi, sin
from pathlib import Path
from random import Random

from PIL import Image

OUT = Path(__file__).parent.parent / "assets"
WIDTH, RICE, WATER, FRAMES = 128, 24, 20, 8
HEIGHT = RICE + WATER

DAY = {
    "stem": "#2f7d3b",
    "lit": "#6fb64a",
    "dark": "#1d5a35",
    "ripe": "#c99a2e",
    "grain": "#ffc65c",
    "husk": "#a86a1f",
    "water": "#5cc3cf",
    "shine": "#b9edf0",
    "deep": "#47a9b8",
}
NIGHT = {
    "stem": "#1f5a44",
    "lit": "#3f8557",
    "dark": "#123f3a",
    "ripe": "#8a7434",
    "grain": "#c9a14e",
    "husk": "#6b5128",
    "water": "#17525f",
    "shine": "#4f93a0",
    "deep": "#10414d",
}
# Height, blades on each side, how far they lean, plants per row, and ripeness.
STAGES = [(8, 1, 3, 14, False), (14, 2, 5, 9, False), (18, 3, 6, 8, False), (18, 3, 6, 8, True)]


def sheet(mode, colors):
    image = Image.new("RGBA", (WIDTH, HEIGHT * FRAMES * len(STAGES)))

    def dot(row, x, y, key):
        if 0 <= y < HEIGHT:
            color = Image.new("RGBA", (1, 1), colors[key]).getpixel((0, 0))
            image.putpixel((round(x) % WIDTH, row * HEIGHT + y), color)

    for stage, (tall, blades, lean, plants, ripe) in enumerate(STAGES):
        for frame in range(FRAMES):
            row = stage * FRAMES + frame
            # The same seed for every frame, so only the breeze moves.
            random = Random(7 + stage)
            for y in range(RICE, HEIGHT):
                for x in range(WIDTH):
                    dot(row, x, y, "shine" if y == RICE and x % 11 < 7 else "water")
            for _ in range(16):
                x, y = random.randrange(WIDTH), random.randrange(RICE + 3, HEIGHT)
                beat = random.random()
                size = round(5 + 4 * sin(2 * pi * (frame / FRAMES + beat)))
                for step in range(size):
                    dot(row, x - size // 2 + step, y, "shine")

            # The back row first: darker, and between the plants in front.
            for back in (True, False):
                for plant in range(plants):
                    root = round((plant + (0.5 if back else 0)) * WIDTH / plants) + random.randrange(-1, 2)
                    height = tall + random.randrange(-2, 2) - (0 if back else 1)
                    wind = (1 + sin(2 * pi * (root / WIDTH - frame / FRAMES))) * tall / 14
                    # What the plant leaves on the water.
                    for depth in range(1, 3 + tall // 5):
                        dot(row, root + (depth + frame // 2) % 2, RICE + depth, "deep")
                    for side in (-1, 1):
                        for blade in range(blades, -1, -1):
                            reach = side * lean * blade / blades
                            long = round(height * (1 - 0.35 * (blade / blades) ** 2))
                            color = "dark" if back else ("stem", "lit")[(blade + (side > 0)) % 2]
                            if ripe and not back and blade % 2:
                                color = "ripe"
                            for step in range(long):
                                t = step / long
                                dot(row, root + side * 0.4 + (reach + wind) * t * t, RICE - 1 - step, color)
                            if ripe and blade != 1:
                                tip = root + side * 0.4 + reach + wind
                                for grain in range(4):
                                    dot(
                                        row,
                                        tip + (side if blade else 1) * min(grain, 2),
                                        RICE - long + max(0, grain - 1),
                                        "husk" if back or grain == 3 else "grain",
                                    )
    path = OUT / f"terrace-{mode}.webp"
    image.save(path, lossless=True, method=6)
    print(path.name, image.size, path.stat().st_size, "bytes")


sheet("day", DAY)
sheet("night", NIGHT)
