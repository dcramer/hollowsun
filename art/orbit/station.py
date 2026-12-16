"""Kestrel Station modular scenery. Metres, +Y up, +Z out of the mounting face.
Run Blender in background mode. The export contains the dense assemblies and
matching simplified backing plates for long views through adjacent rooms.
"""

import base64
import json
import math
from pathlib import Path
import struct
import sys

import bpy
import bmesh
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT.parent)]
import components as g
from occlusion import bake

black = 0x151F26
slate = 0x354653
steel = 0x627787
nickel = 0xABADA5
shell = 0xDCD9BF
heat = 0xDD6424
copper = 0xA76038
pipe = 0x386C88
cold = 0xA5D9DC
rubber = 0x13171C
# Finish indices 1..4 use a common quadrant on the maintenance texture.
# 5 is the station's repeating service run and 6 takes local sector paint.
B = "body"
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
data = {}
g.begin()


def plate(c, x, y, z, w, h, d, ch=0.03, finish=0):
    # Pressed steel return with diagonal notches, depth lands and a rolled lip.
    r = min(ch, w * 0.22, h * 0.22)
    lip = min(0.011, r * 0.42, d * 0.28)
    pts = []
    faces = []
    for i, (dz, offset) in enumerate([(-d / 2, 0), (d / 2 - lip, 0), (d / 2, lip)]):
        a = w / 2 - offset
        b = h / 2 - offset
        path = [
            (-a + r, -b),
            (a - r, -b),
            (a, -b + r),
            (a, b - r),
            (a - r, b),
            (-a + r, b),
            (-a, b - r),
            (-a, -b + r),
        ]
        pts.extend([(x + u, y + v, z + dz) for u, v in path])
        if i:
            for j in range(8):
                k = i * 8 + j
                l = i * 8 + (j + 1) % 8
                faces.append((k - 8, l - 8, l, k))
    faces.extend([tuple(reversed(range(8))), tuple(range(16, 24))])
    g.add(B, c, pts, faces, finish)


def axle(c, p, axis, r, h, n=12, finish=0):
    p = V(p)
    a = V(axis).normalized()
    edge = min(0.009, h * 0.17, r * 0.2)
    g.loft(
        B, c, [(p + a * t, u, u) for t, u in [(-h / 2, r), (h / 2 - edge, r), (h / 2, r - edge)]], n, finish
    )


def hose(c, points, r, res=9):
    path = [V(p) for p in points]
    route = [path[0]]
    for j in range(1, len(path) - 1):
        a, b, d = path[j - 1 : j + 2]
        start = b.lerp(a, min(0.415, 1.92 * r / (a - b).length))
        end = b.lerp(d, min(0.415, 1.92 * r / (d - b).length))
        for i in range(5):
            t = i / 4
            route.append(start.lerp(b, t).lerp(b.lerp(end, t), t))
    route.append(path[-1])
    g.loft(B, c, [(p, r, r) for p in route], res)


def corners(a, b, z, r=0.018):
    for x in [-a, a]:
        for y in [-b, b]:
            axle(iron, (x, y, z), Z, r, 0.014, 6)


iron = 0x252F36


def housing(mode, near):
    plate(iron, 0, 0, 0.016, 1.66, 1.66, 0.061, 0.088)
    plate(0xFFFFFF, 0, 0, 0.052, 1.603, 1.603, 0.035, 0.051, mode)
    if not near:
        return
    corners(0.75, 0.75, 0.076)
    if mode == 1:
        # Raised door skins map to the *same* UVs as the recessed seams.
        plate(0xFFFFFF, -0.316, 0.163, 0.081, 0.813, 1.18, 0.028, 0.111, 1)
        for y in [0.435, -0.227]:
            plate(0xFFFFFF, 0.437, y, 0.081, 0.584, 0.566, 0.028, 0.071, 1)
        for x, y in [(-0.032, 0.172), (0.596, 0.441), (0.596, -0.218)]:
            for sign in [-1, 1]:
                plate(black, x + sign * 0.069, y, 0.105, 0.034, 0.073, 0.035, 0.008)
            axle(nickel, (x, y, 0.132), X, 0.011, 0.157, 9)
        for y in [-0.36, 0.65]:
            axle(steel, (-0.716, y, 0.101), Y, 0.031, 0.161, 12)
            for s in [-1, 1]:
                axle(nickel, (-0.716, y + s * 0.044, 0.101), Y, 0.036, 0.035)
        for j in range(5):
            plate(slate, -0.475, -0.566 - 0.043 * j, 0.091, 0.316, 0.016, 0.049, 0.005)
    elif mode == 2:
        for j in range(3):
            x = -0.481 + 0.115 * j
            plate(black, x, 0.537, 0.092, 0.091, 0.149, 0.059, 0.013)
            plate(nickel, x, 0.549, 0.127, 0.045, 0.078, 0.035, 0.008)
        for i in range(4):
            hose(
                [rubber, copper, pipe, rubber][i],
                [
                    (-0.337, 0.805, 0.042),
                    (-0.227 + 0.056 * i, 0.687, 0.115),
                    (-0.114 + 0.054 * i, 0.247, 0.105),
                    (-0.548 + 0.041 * i, 0.147 - 0.038 * i, 0.128),
                    (-0.688 + 0.039 * i, -0.658, 0.119),
                    (-0.608, -0.787, 0.032),
                ],
                0.016,
            )
        for j in range(3):
            y = 0.054 - j * 0.332
            plate(steel, 0.424, y, 0.093, 0.517, 0.062, 0.048, 0.011)
            for x in [0.239, 0.614]:
                axle(nickel, (x, y, 0.125), Z, 0.021, 0.019, 6)
        for i in [-1, 1]:
            p = (-0.315 + i * 0.093, -0.394, 0.118)
            axle(nickel, p, Y, 0.068, 0.366, 18)
            for end in [-1, 1]:
                axle(black, V(p) + Y * (end * 0.135), Y, 0.071, 0.039)
            axle(heat, p, Y, 0.07, 0.079)
    elif mode == 3:
        for j in range(5):
            y = (j - 2) * 0.303
            plate(0xFFFFFF, 0, y, 0.075, 1.48, 0.131, 0.029, 0.032, 3)
        axle(iron, (0, 0, 0.105), Y, 0.024, 1.54, 14)
        for y in [-0.557, -0.228, 0.215, 0.568]:
            plate(steel, 0, y, 0.117, 0.247, 0.058, 0.036, 0.009)
            axle(nickel, (0, y, 0.122), Y, 0.034, 0.106, 10)
            for s in [-1, 1]:
                axle(iron, (s * 0.095, y, 0.14), Z, 0.017, 0.016, 6)
        for x in [-0.738, 0.738]:
            plate(black, x, 0, 0.11, 0.088, 1.354, 0.043, 0.023)
            for y in [-0.406, 0.406]:
                plate(nickel, x, y, 0.138, 0.118, 0.142, 0.048)
    else:
        # The guard, stamped centre cap and steel shroud stand proud of the intake.
        for j in range(11):
            y = (j - 5) * 0.128
            axle(iron, (0, y, 0.117), X, 0.012, 1.408, 9)
        axle(slate, (0, 0, 0.092), Z, 0.175, 0.081, 32)
        axle(nickel, (0, 0, 0.14), Z, 0.145, 0.037, 32)
        axle(black, (0, 0, 0.159), Z, 0.072, 0.027, 16)
        for j in range(12):
            a = math.tau * j / 12
            axle(nickel, (math.cos(a) * 0.717, math.sin(a) * 0.717, 0.097), Z, 0.023, 0.04, 6)
        ring = [
            (math.cos(i * math.tau / 48) * 0.696, math.sin(i * math.tau / 48) * 0.696, 0.091)
            for i in range(49)
        ]
        g.loft(B, steel, [(p, 0.023, 0.023) for p in ring], 8)


def manifold(near):
    # A recessed distribution rack spanning a two metre service slot.
    plate(black, 0, 0, -0.043, 1.974, 2.498, 0.124, 0.178)
    plate(0xFFFFFF, 0, 0, 0.012, 1.89, 2.398, 0.047, 0.076, 5)
    for x in [-0.918, 0.918]:
        plate(steel, x, 0, 0.071, 0.127, 2.377, 0.101)
        plate(nickel, x, 0.067, 0.127, 0.061, 1.88, 0.039, 0.016)
    for i in range(3):
        y = 0.943 - 0.253 * i
        axle([pipe, iron, copper][i], (0, y, 0.123), X, 0.104, 1.822, 16)
        for s in [-1, 1]:
            axle(nickel, (s * 0.693, y, 0.123), X, 0.112, 0.086)
            axle(iron, (s * 0.463, y, 0.123), X, 0.121, 0.053)
    plate(iron, 0.38, -0.118, 0.092, 0.809, 0.531, 0.127, 0.095)
    for i in range(2):
        x = 0.198 + 0.37 * i
        axle(nickel, (x, -0.088, 0.175), Z, 0.15, 0.116, 24)
        axle(black, (x, -0.088, 0.237), Z, 0.126, 0.025, 24)
        axle(shell, (x, -0.088, 0.249), Z, 0.112, 0.026, 24)
    for j in range(2):
        x = -0.671 + 0.308 * j
        axle(steel, (x, -0.419, 0.132), Y, 0.095, 1.41)
        axle([heat, nickel][j], (x, -0.337, 0.134), Y, 0.129, 0.741, 18)
        for y in [-0.637, -0.083]:
            axle(iron, (x, y, 0.134), Y, 0.136, 0.072)
    if not near:
        return
    for j in range(2):
        x = 0.198 + 0.37 * j
        for i in range(10):
            a = (i - 4.5) * 0.481
            axle(iron, (x + 0.087 * math.sin(a), -0.088 + 0.087 * math.cos(a), 0.265), Z, 0.005, 0.006, 6)
        axle(black, (x, -0.088, 0.266), Z, 0.02, 0.017)
        hose(rust, [(x, -0.088, 0.272), (x + 0.058 - 0.1 * j, -0.027, 0.272)], 0.007)
    for j, c in enumerate([black, copper, rubber, pipe, black, heat]):
        x = 0.087 + 0.116 * j
        hose(
            c,
            [
                (x, -0.32, 0.14),
                (x, -0.47, 0.219),
                (-0.122 + 0.107 * j, -0.709 - 0.024 * j, 0.167),
                (-0.121 + 0.107 * j, -1.13, 0.163),
                (0.177 + 0.107 * j, -1.204, 0.007),
            ],
            0.029,
        )
    for y in [-0.473, -1.067]:
        plate(nickel, 0.337, y, 0.235, 1.09, 0.074, 0.051)
        for x in [-0.132, 0.819]:
            axle(iron, (x, y, 0.268), Z, 0.023, 0.018, 6)
    for side in [-1, 1]:
        for j in range(8):
            axle(iron, (side * 0.918, -0.92 + j * 0.256, 0.148), Z, 0.025, 0.027, 6)


rust = 0xC4371F


def trunk(near):
    plate(black, 0, 0, -0.011, 0.676, 3.102, 0.089, 0.096)
    for i, c in enumerate([slate, pipe, rubber]):
        x = (i - 1) * 0.194
        axle(c, (x, 0, 0.124), Y, 0.084, 3.07, 14)
        for y in [-1.219, 0.982]:
            axle(nickel, (x, y, 0.124), Y, 0.097, 0.089)
            axle(0xFFFFFF, (x, y + 0.104, 0.124), Y, 0.09, 0.087, 14, 6)
    for y in [-1.428, -0.231, 1.316]:
        plate(steel, 0, y, 0.171, 0.671, 0.142, 0.231, 0.062)
        plate(iron, 0, y, 0.277, 0.492, 0.086, 0.044, 0.018)
        if near:
            for s in [-1, 1]:
                axle(nickel, (s * 0.292, y, 0.297), Z, 0.028, 0.029, 6)
    if not near:
        return
    for i, c in enumerate([heat, black, iron]):
        x = -0.221 + i * 0.052
        hose(
            c,
            [
                (x, 1.31, 0.228),
                (x * 0.45, 0.677, 0.275),
                (0.13 + 0.041 * i, -0.113, 0.231),
                (0.119 + 0.041 * i, -0.61, 0.244),
                (x, -1.062, 0.218),
                (x, -1.377, 0.213),
            ],
            0.019,
            8,
        )


def cell(near):
    # A tall heat recovery canister with an insulated shoulder and a breather loop.
    for r, h, y, c in [
        (0.371, 3.155, 0, iron),
        (0.466, 2.67, 0, steel),
        (0.482, 2.226, 0, shell),
        (0.493, 0.347, 0.345, 0xFFFFFF),
        (0.49, 0.053, 0.068, iron),
    ]:
        axle(c, (0, y, 0), Y, r, h, 28, 6 if c == 0xFFFFFF else 0)
    for s in [-1, 1]:
        for r, h, d, c in [
            (0.524, 0.144, 1.113, black),
            (0.534, 0.052, 1.201, nickel),
            (0.405, 0.097, 1.441, heat),
        ]:
            axle(c, (0, s * d, 0), Y, r, h, 28)
        hose(
            copper,
            [
                (s * 0.521, 1.022, 0),
                (s * 0.615, 1.322, 0.004),
                (s * 0.615, 1.738, 0.004),
                (s * 0.241, 1.738, 0.005),
                (s * 0.241, 1.489, 0.003),
            ],
            0.041,
        )
    if not near:
        return
    for j in range(10):
        a = math.tau * j / 10
        p = (math.sin(a) * 0.509, 0, math.cos(a) * 0.509)
        axle(slate, p, Y, 0.025, 2.475, 8)
        for s in [-1, 1]:
            axle(nickel, V(p) + Y * (1.19 * s), Y, 0.044, 0.241, 8)
    plate(iron, 0, -0.412, 0.488, 0.313, 0.572, 0.099, 0.034)
    for i in range(7):
        plate(steel, 0, -0.632 + 0.075 * i, 0.551, 0.242, 0.031, 0.042, 0.005)


def sensor(near):
    # Optical relay camera. A toroidal gimbal pivots between the trunnions.
    axle(iron, (0, 0, 0), Z, 0.737, 0.468, 32)
    axle(pipe, (0, 0, 0.223), Z, 0.689, 0.166, 36)
    for s in [-1, 1]:
        plate(steel, s * 0.633, 0, 0.544, 0.239, 0.567, 0.916, 0.084)
        axle(iron, (s * 0.601, 0, 0.763), X, 0.227, 0.523, 22)
        axle(heat, (s * 0.841, 0, 0.763), X, 0.153, 0.091, 18)
        if near:
            hose(
                black,
                [
                    (s * 0.731, 0, 0.832),
                    (s * 0.947, 0.022, 1.057),
                    (s * 1.036, 0.073, 0.641),
                    (s * 1.08, 0.094, 0.211),
                    (s * 0.601, 0.115, 0.118),
                ],
                0.049,
            )
    g.shell(B, steel, (0, 0, 0.763), (0.594, 0.623, 0.62), 0, 24)
    for z, r, h, c in [
        (0.943, 0.566, 0.299, iron),
        (1.091, 0.541, 0.086, heat),
        (1.162, 0.479, 0.102, steel),
        (1.188, 0.423, 0.081, black),
        (1.24, 0.354, 0.071, nickel),
    ]:
        axle(c, (0, 0, z), Z, r, h, 32)
    g.shell(B, 0x194050, (0, 0, 1.267), (0.338, 0.338, 0.19), 0, 24)
    if not near:
        return
    for j in range(16):
        a = math.tau * j / 16
        axle(steel, (0.485 * math.sin(a), 0.485 * math.cos(a), 1.137), Z, 0.022, 0.042, 8)
        axle(iron, (0.632 * math.sin(a), 0.632 * math.cos(a), 0.258), Z, 0.029, 0.152, 8)


def sterile(near):
    # A seven-lens surgical head, recessed dais, ceramic fins, and handles.
    axle(iron, (0, 0, -0.076), Z, 0.603, 0.276, 28)
    g.loft(
        B,
        shell,
        [
            (V((0, 0, z)), r, r)
            for z, r in [(0.013, 0.522), (0.193, 0.807), (0.362, 0.939), (0.485, 0.93), (0.581, 0.838)]
        ],
        48,
    )
    axle(0x216764, (0, 0, 0.512), Z, 0.921, 0.063, 42)
    axle(slate, (0, 0, 0.58), Z, 0.781, 0.098, 44)
    for j in range(7):
        angle = math.tau * j / 6
        x = 0.497 * math.sin(angle) if j else 0
        y = 0.497 * math.cos(angle) if j else 0
        axle(black, (x, y, 0.648), Z, 0.242, 0.112, 24 if near else 12)
        if near:
            axle(nickel, (x, y, 0.701), Z, 0.211, 0.027, 24)
            axle(pipe, (x, y, 0.719), Z, 0.187, 0.032, 24)
            for i in range(5):
                a = math.tau * i / 5
                axle(cold, (x + 0.094 * math.cos(a), y + 0.094 * math.sin(a), 0.74), Z, 0.048, 0.019, 10)
    if not near:
        return
    for side in [-1, 1]:
        hose(
            steel,
            [
                (side * 0.808, -0.299, 0.291),
                (side * 1.128, -0.299, 0.311),
                (side * 1.128, 0.299, 0.311),
                (side * 0.808, 0.299, 0.291),
            ],
            0.046,
        )
    for i in range(20):
        a = math.tau * i / 20
        axle(iron, (0.844 * math.cos(a), 0.844 * math.sin(a), 0.558), Z, 0.017, 0.079, 7)


def bracket(near):
    # Forked steel knee. The clear gap between the cheeks carries the return
    # hose, while a pinned diagonal strut takes the cantilever load.
    plate(iron, 0, -0.116, 0.038, 0.54, 2.688, 0.192, 0.104)
    plate(steel, 0, -0.309, 0.164, 0.463, 2.169, 0.144, 0.124)
    plate(black, 0, -0.417, 0.232, 0.286, 1.724, 0.052, 0.086)
    plate(steel, 0, 1.12, 0.745, 0.701, 0.387, 1.738, 0.124)
    plate(iron, 0, 1.205, 0.879, 0.73, 0.139, 1.679, 0.031)
    plate(heat, 0, 1.127, 1.614, 0.612, 0.245, 0.066, 0.049)
    for side in [-1, 1]:
        x = side * 0.244
        p = V((x, -0.647, 0.323))
        q = V((x, 0.928, 1.454))
        mid = p.lerp(q, 0.5)
        vec = q - p
        tilt = math.atan2(vec.z, vec.y)
        g.slab(B, steel, mid, (0.149, vec.length + 0.181, 0.305), 0.037, (tilt, 0, 0))
        g.slab(B, iron, mid + X * side * 0.067, (0.055, vec.length - 0.135, 0.193), 0.022, (tilt, 0, 0))
        g.slab(B, nickel, mid + X * side * 0.093, (0.021, vec.length - 0.385, 0.059), 0.005, (tilt, 0, 0))
        for point in [p, q]:
            axle(iron, point, X, 0.178, 0.293, 18)
            axle(heat, point + X * side * 0.151, X, 0.142, 0.028, 18)
            axle(nickel, point + X * side * 0.174, X, 0.083, 0.047, 8)
        if not near:
            continue
        for r in [0.173, 0.51, 0.827]:
            axle(black, p.lerp(q, r) + X * side * 0.11, X, 0.052, 0.054, 10)
        hose(
            heat if side == 1 else rubber,
            [
                (x * 0.5, -1.29, 0.192),
                (x * 0.5, -1.06, 0.327),
                (x * 0.38, -0.03, 0.31),
                (x * 0.38, 0.214, 0.487),
                (x * 0.38, 0.366, 1.287),
                (x * 0.38, 0.948, 1.41),
            ],
            0.057,
        )
    if near:
        for i in range(6):
            g.slab(B, slate, (0, 0.981, 0.191 + i * 0.221), (0.604, 0.122, 0.119), 0.011)
        for i in range(4):
            plate(nickel, 0, -1.265 + i * 0.113, 0.373, 0.462, 0.032, 0.067)
        for y, z in [(-0.647, 0.323), (0.928, 1.454)]:
            axle(steel, (0, y, z), X, 0.096, 0.526, 18)


# Package the face sheets with the source scene for inspection in Material Preview.
# The game adds sector paint, scuffs and its light response in lighting.js.
def preview(name, texture=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    shader = nodes.get("Principled BSDF")
    shader.inputs["Metallic"].default_value = 0.39
    shader.inputs["Roughness"].default_value = 0.63
    col = nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Pigment"
    col.location = (-720, 180)
    dye = col.outputs[0]
    if texture:
        image = nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(str(ROOT.parents[1] / "public/art" / (texture + ".png")))
        image.image.pack()
        image.location = (-750, -30)
        mix = nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        mix.location = (-388, 182)
        link(image.outputs[0], mix.inputs[1])
        link(dye, mix.inputs[2])
        dye = mix.outputs[0]
    link(dye, shader.inputs["Base Color"])
    return mat


materials = [
    preview("Powder coat"),
    preview("Service hatches", "maintenance"),
    preview("Feed lines", "service"),
]


def skin(me):
    for mat in materials:
        me.materials.append(mat)
    uv = me.uv_layers.new(name="Station")
    for face in me.polygons:
        mode = g.binding[face.vertices[0]][2]
        face.material_index = 1 if mode in range(1, 5) else 2 if mode == 5 else 0
        for i in face.loop_indices:
            point = me.vertices[me.loops[i].vertex_index].co
            if mode == 5:
                uv.data[i].uv = (point.x * 0.482, point.y * 0.482)
            elif mode in range(1, 5):
                u, v = [min(0.988, max(0.012, 0.5 + point[k] / 1.6)) for k in [0, 1]]
                uv.data[i].uv = ((u + (mode - 1) % 2) * 0.5, (v + 1 - (mode - 1) // 2) * 0.5)


def export(name, order):
    me = bpy.data.meshes.new(name)
    me.from_pydata(g.verts, [], g.faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.verts.index_update()
    assert len(bm.verts) < 65536
    attr = me.color_attributes.new("Pigment", "BYTE_COLOR", "POINT")
    stream = bytearray()
    for v, ao in zip(bm.verts, bake(bm)):
        _, color, mat = g.binding[v.index]
        rgb = [color >> k & 255 for k in (16, 8, 0)]
        attr.data[v.index].color_srgb = [j / 255 * (1 - ao / 170) for j in rgb] + [1.0]
        stream += struct.pack("<3h5B", *[round(x * 10000) for x in v.co], *rgb, mat, ao)
    for face in bm.faces:
        stream += struct.pack("<3H", *[v.index for v in face.verts])
    print(name, len(bm.verts), len(bm.faces), flush=True)
    data[name] = [len(bm.verts), base64.b64encode(stream).decode()]
    bm.free()
    skin(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.rotation_euler.x = math.pi / 2
    ob.location.x = (order % 5 - 2) * 2.49
    ob.location.z = (1 - order // 5) * 3.8
    ob.hide_viewport = ob.hide_render = name.endswith("Far")
    g.begin()


for i, name in enumerate(
    ["access", "relay", "freight", "intake", "manifold", "trunk", "vessel", "sensor", "sterile", "bracket"]
):
    for near in [True, False]:
        if i < 4:
            housing(i + 1, near)
        else:
            [manifold, trunk, cell, sensor, sterile, bracket][i - 4](near)
        export(name if near else name + "Far", i)
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        area.spaces.active.shading.color_type = "VERTEX"
        area.spaces.active.region_3d.view_rotation = (0.70710678, 0.70710678, 0, 0)
        area.spaces.active.region_3d.view_distance = 13
        area.spaces.active.region_3d.view_location = (0, 0, 2)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Station.blend"), compress=True)
(ROOT.parents[1] / "public/art/station.js").write_text(
    "export default " + json.dumps(data, separators=(",", ":")) + "\n"
)
