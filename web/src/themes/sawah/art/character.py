"""Model the character from voxels and render his sprite sheets.

    blender -b --factory-startup -P character.py -- <output folder>

Every body part is a grid of cubes that turns around its joint. Each frame is
rendered at one sample per pixel with flat colors per side, so the result is
pixel art without any smoothing. pack.py turns the frames into sheets.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

OUT = Path(sys.argv[sys.argv.index("--") + 1])
WIDTH, HEIGHT = 56, 64
# Pixels per voxel. The body is 36 voxels tall.
SCALE = 1.5
TILT = math.radians(12)

HAIR, HAIR_LIT, SIDES = "#15171f", "#2b2f3d", "#4a3c38"
SKIN, SKIN_LOW, BLUSH = "#d99a6c", "#c07f55", "#d4806a"
SHIRT, SHIRT_LIT = "#1c1f29", "#2d3140"
PANTS, PANTS_LOW, POCKET = "#eeeadb", "#aeab9c", "#d8d4c3"
SHOE, SOLE = "#fbfaf2", "#aab0ad"
EYE, MOUTH, WHITE = "#1a1512", "#8d4a3a", "#fff8ea"


def linear(color, factor):
    values = [int(color[i : i + 2], 16) / 255 * factor for i in (1, 3, 5)]
    return [min(1, v) ** 2.2 for v in values] + [1]


# Light comes from the upper left of the picture, like the sun in the scene.
SIDES_LIGHT = {
    (0, 0, 1): 1.12,
    (0, 0, -1): 0.6,
    (0, -1, 0): 1.0,
    (0, 1, 0): 0.7,
    (-1, 0, 0): 0.92,
    (1, 0, 0): 0.78,
}
materials = {}


def material(color, light):
    key = (color, light)
    if key not in materials:
        made = bpy.data.materials.new(f"{color}-{light}")
        made.use_nodes = True
        nodes = made.node_tree.nodes
        nodes.clear()
        emit = nodes.new("ShaderNodeEmission")
        emit.inputs[0].default_value = linear(color, light)
        output = nodes.new("ShaderNodeOutputMaterial")
        made.node_tree.links.new(emit.outputs[0], output.inputs[0])
        materials[key] = made
    return materials[key]


def box(cells, x, y, z, color):
    """Fill ranges of cells. x runs to his left, y to his back, z up."""
    for i in range(*x):
        for j in range(*y):
            for k in range(*z):
                cells[i, j, k] = color


def part(name, cells, joint, parent):
    vertices, faces, used, slots = [], [], [], {}
    for (i, j, k), color in cells.items():
        for side, light in SIDES_LIGHT.items():
            if (i + side[0], j + side[1], k + side[2]) in cells:
                continue
            axis = next(a for a in range(3) if side[a])
            others = [a for a in range(3) if a != axis]
            corners = []
            for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)):
                corner = [i, j, k]
                corner[axis] += side[axis] > 0
                corner[others[0]] += u
                corner[others[1]] += v
                corners.append(Vector(corner) - Vector(joint))
            faces.append(range(len(vertices), len(vertices) + 4))
            vertices += corners
            used.append(slots.setdefault((color, light), len(slots)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], [list(face) for face in faces])
    for color, light in slots:
        mesh.materials.append(material(color, light))
    for face, slot in zip(mesh.polygons, used):
        face.material_index = slot
    made = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(made)
    made.parent = parent
    made.location = Vector(joint) - Vector(parent["joint"]) if parent else joint
    made["joint"] = joint
    return made


def head(eyes):
    cells = {}
    box(cells, (-7, 7), (-6, 6), (21, 32), SKIN)
    box(cells, (-7, 7), (-6, 6), (21, 22), SKIN_LOW)
    # Two block: short sides under a long top that parts in the middle.
    box(cells, (-7, 7), (0, 6), (24, 32), SIDES)
    box(cells, (-7, 7), (4, 6), (22, 27), SIDES)
    box(cells, (-8, 8), (-7, 7), (31, 35), HAIR)
    box(cells, (-7, 7), (-6, 6), (35, 36), HAIR)
    box(cells, (-8, 8), (3, 7), (28, 31), HAIR)
    for x, low in ((-8, 27), (-7, 27), (-6, 29), (-5, 29), (-4, 29), (-3, 30), (-2, 30)):
        box(cells, (x, x + 1), (-7, -6), (low, 31), HAIR)
        box(cells, (-x - 1, -x), (-7, -6), (low, 31), HAIR)
    box(cells, (-8, -7), (-7, 0), (28, 31), HAIR)
    box(cells, (7, 8), (-7, 0), (28, 31), HAIR)
    # Shine on the top, and the parting.
    box(cells, (-6, -2), (-7, -6), (32, 33), HAIR_LIT)
    box(cells, (2, 5), (-7, -6), (32, 33), HAIR_LIT)
    box(cells, (-5, 5), (-3, 0), (35, 36), HAIR_LIT)
    # Ears.
    box(cells, (-8, -7), (-1, 1), (24, 27), SKIN_LOW)
    box(cells, (7, 8), (-1, 1), (24, 27), SKIN_LOW)
    for x in (-5, 3):
        if eyes == "open":
            box(cells, (x, x + 2), (-6, -5), (25, 28), EYE)
            cells[x, -6, 27] = WHITE
        else:
            box(cells, (x, x + 2), (-6, -5), (25, 26), EYE)
    for x in (-6, 4):
        box(cells, (x, x + 2), (-6, -5), (23, 24), BLUSH)
    box(cells, (-2, 2), (-6, -5), (23, 24), MOUTH)
    return cells


def torso():
    cells = {}
    box(cells, (-2, 2), (-2, 2), (20, 21), SKIN_LOW)
    box(cells, (-5, 5), (-3, 3), (11, 20), SHIRT)
    box(cells, (-3, 3), (-3, -2), (19, 20), SHIRT_LIT)
    box(cells, (-2, 2), (-3, -2), (19, 20), SKIN_LOW)
    box(cells, (-5, 5), (-3, 3), (10, 11), PANTS)
    return cells


def arm(x):
    cells = {}
    box(cells, (x, x + 3), (-2, 2), (15, 20), SHIRT)
    box(cells, (x, x + 3), (-2, 2), (15, 16), SHIRT_LIT)
    box(cells, (x, x + 3), (-2, 1), (10, 15), SKIN)
    return cells


def leg(x, outside, inside):
    cells = {}
    box(cells, (x, x + 5), (-3, 3), (3, 11), PANTS)
    # A shadow down the inner leg keeps the two apart when he stands.
    box(cells, (inside, inside + 1), (-3, 3), (2, 10), PANTS_LOW)
    box(cells, (x, x + 5), (-3, 3), (2, 3), PANTS_LOW)
    # The cargo pocket stands out from the leg, with a darker flap.
    box(cells, (outside, outside + 1), (-2, 2), (5, 9), POCKET)
    box(cells, (outside, outside + 1), (-2, 2), (8, 9), PANTS_LOW)
    box(cells, (x, x + 5), (-4, 3), (1, 2), SHOE)
    box(cells, (x, x + 5), (-4, 2), (2, 3), SHOE)
    box(cells, (x, x + 5), (-4, 3), (0, 1), SOLE)
    return cells


bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()

root = bpy.data.objects.new("root", None)
root["joint"] = (0, 0, 0)
bpy.context.collection.objects.link(root)
body = part("torso", torso(), (0, 0, 11), root)
heads = {name: part(name, head(name), (0, 0, 21), body) for name in ("open", "shut")}
arms = [part("arm", arm(x), (x + 1.5, 0, 19), body) for x in (-8, 5)]
legs = [
    part("leg", leg(x, out, inner), (x + 2.5, 0, 11), root)
    for x, out, inner in ((-5, -6, -1), (0, 5, 0))
]

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 1
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.cycles.pixel_filter_type = "BOX"
scene.cycles.filter_width = 0.01
scene.render.film_transparent = True
scene.render.resolution_x = WIDTH
scene.render.resolution_y = HEIGHT
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"

camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
bpy.context.collection.objects.link(camera)
camera.data.type = "ORTHO"
camera.data.ortho_scale = max(WIDTH, HEIGHT) / SCALE
camera.rotation_euler = Euler((math.pi / 2 - TILT, 0, 0))
# Feet stand four pixels above the lower edge.
aim = Vector((0, 0, (HEIGHT / 2 - 5) / SCALE / math.cos(TILT)))
camera.location = aim + camera.rotation_euler.to_matrix() @ Vector((0, 0, 100))
scene.camera = camera


def frame(name, turn, swing=0.0, lift=0.0, wave=None, eyes="open"):
    root.rotation_euler.z = math.radians(turn)
    root.location.z = lift
    for key, each in heads.items():
        each.hide_render = key != eyes
    for side, (each_arm, each_leg) in enumerate(zip(arms, legs)):
        sign = 1 if side else -1
        each_leg.rotation_euler.x = math.radians(sign * swing * 36)
        each_arm.rotation_euler = Euler((math.radians(-sign * swing * 34), 0, 0))
    if wave is not None:
        arms[0].rotation_euler = Euler((0, math.radians(wave), 0))
    scene.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)


# He faces right in every frame; the page mirrors him to face left.
frame("0-idle", 24)
frame("1-blink", 24, eyes="shut")
frame("2-turn", 48)
for step in range(8):
    phase = step / 8 * math.tau
    frame(f"{3 + step}-walk", 68, math.sin(phase), abs(math.cos(phase)) * 0.7)
frame("11-wave", 14, wave=112)
frame("12-wave", 14, wave=138)
