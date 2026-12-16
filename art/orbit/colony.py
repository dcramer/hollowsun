"""Kestrel colony. Local XY is the substrate, +Z points out. Metres.
The first channel records tissue type, the second the cross-section of a strand.
Run blender -b --factory-startup --python-exit-code 1 -P art/orbit/colony.py.
"""

import base64
import json
import random
import struct
from math import sin, cos, pi, sqrt
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
rng = random.Random()
stream = {}
palette = [
    (0.18, 0.047, 0.081),
    (0.37, 0.132, 0.102),
    (0.107, 0.065, 0.121),
    (0.82, 0.318, 0.049),
    (0.71, 0.517, 0.341),
]
mats = []
for name, color in zip(["Artery", "Suture", "Carapace", "Photophore", "Barb"], palette):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.roughness = 0.34
    mats.append(mat)


def axis(a):
    return V((cos(a), sin(a), 0))


def sweep(points, radii, sides, kind, flatten=1, flutes=0):
    # Carry a transverse frame along the vessel. A chord between successive
    # directions keeps the pinched ends smooth on sharply folded barbs.
    start = len(verts)
    side = Z.cross(points[1] - points[0]).normalized()
    if not side.length:
        side = X
    for j, (center, r) in enumerate(zip(points, radii)):
        tangent = (points[min(j + 1, len(points) - 1)] - points[max(j - 1, 0)]).normalized()
        up = tangent.cross(side).normalized()
        side = up.cross(tangent).normalized()
        for k in range(sides):
            a = k * 2 * pi / sides
            u = sin(a)
            offset = (side * cos(a) + up * u * flatten) * r * (1 + flutes * sin(a * 4 + j * 0.14))
            v = center + offset
            verts.append(tuple(v))
            attrs.append((kind, 0.5 + 0.5 * u, j / (len(points) - 1)))
            if j:
                i = start + j * sides + k
                q = start + j * sides + (k + 1) % sides
                faces.append((i - sides, q - sides, q, i))
    end = len(verts) - sides
    faces.extend([tuple(range(start + sides - 1, start - 1, -1)), tuple(range(end, end + sides))])


def artery(a, length, bulge, near, branch=False, origin=V((0, 0, 0))):
    steps = (22 if near else 11) if not branch else (12 if near else 6)
    x, y = axis(a), axis(a + pi / 2)
    phase = rng.uniform(0, 6)
    curl = rng.uniform(-0.48, 0.48)
    path = []
    sizes = []
    for j in range(steps + 1):
        t = j / steps
        r = max(0.001, bulge * (1 - t) ** 1.26 * (1 + 0.13 * sin(t * 23 + phase) + 0.05 * sin(t * 57)))
        wrinkle = 0.109 * sin(t * 8 + phase) + 0.037 * sin(t * 18 + phase) + curl * t
        z = bulge * (0.36 + 0.535 * sin(t * 12 + phase)) * sin(pi * t) + 0.027
        path.append(origin + x * (length * t) + y * (length * t * wrinkle) + Z * z)
        sizes.append(r)
    sweep(path, sizes, 8 if near else 5, 0, 0.73, 0.058)
    if branch:
        return
    if near:
        for sign in [-1, 1]:
            # Delicate capillaries trail a contracting main strand.
            for k in range(2):
                lace = []
                for i, (p, d) in enumerate(zip(path, sizes)):
                    a = 0.35 + 1.25 * k + 0.49 * sin(i * 0.66 + phase)
                    lace.append(p + y * (sign * d * cos(a) * 1.04) + Z * (d * sin(a) * 0.75))
                sweep(lace, [0.001 + d * 0.069 for d in sizes], 4, 1 if k else 2)
            strand = [
                p + y * (sign * d * (0.83 + 0.24 * sin(i * 0.62))) + Z * d * (0.27 + 0.35 * sin(i * 0.57))
                for i, (p, d) in enumerate(zip(path, sizes))
            ]
            sweep(strand, [d * 0.18 for d in sizes], 5, 1)
    for j, side in enumerate([-1, 1]):
        t = int((0.24 + j * 0.24) * steps)
        artery(
            a + side * rng.uniform(0.39, 1.2),
            length * rng.uniform(0.28, 0.58),
            sizes[t] * 0.47,
            near,
            True,
            path[t] - 0.027 * Z,
        )
    # Both levels of detail take the same seeded branches. Otherwise all
    # subsequent vessels and luminous cysts jump as the camera approaches.
    for station in (4, 10, 14):
        j = station if near else station // 2
        p, d = path[j], sizes[j]
        side = 1 if station == 10 else -1
        artery(
            a + side * rng.uniform(0.54, 1.38),
            length * rng.uniform(0.2, 0.45),
            d * 0.22,
            near,
            True,
            p - 0.019 * Z,
        )
    if near and bulge > 0.09:
        # Transverse chitin bands clasp the broad end of a vessel.
        for i in (2, 4, 6):
            p, r = path[i], sizes[i]
            sweep(
                [
                    p
                    + y * (r * 1.11 * cos(j * pi / 10))
                    + Z * (r * 0.77 * sin(j * pi / 10))
                    + x * (0.05 * sin(j * pi / 10))
                    for j in range(11)
                ],
                [0.025 * sin(0.1 + 0.29 * j) ** 0.65 for j in range(11)],
                6,
                2,
            )


def cyst(center, r, h, near):
    steps = 9 if near else 5
    fall = rng.uniform(0.14, 0.33)
    push = axis(rng.uniform(0, 2 * pi))
    path = []
    sizes = []
    for k in range(steps + 1):
        f = k / steps
        path.append(center + h * (Z * f + push * fall * f * f))
        sizes.append(r * (0.033 + sin(pi * f) ** 0.55) * (0.74 + 0.48 * f))
    sweep(path, sizes, 12 if near else 7, 3, 0.95, 0.053)
    for i in range(4 if near else 3):
        x = axis(i * pi * 0.5)
        sweep(
            [p + x * d * 0.942 for p, d in zip(path, sizes)],
            [r * (0.25 * (1 - j / steps) ** 1.74 + 0.043) for j in range(steps + 1)],
            5,
            2,
            0.91,
        )


def lamella(a, r, h, near):
    x = axis(a)
    steps = 12 if near else 5
    path = []
    sizes = []
    for j in range(steps + 1):
        t = j / steps
        path.append(x * (r + h * (0.66 * t - 0.52 * t * t)) + Z * (h * t - 0.026))
        sizes.append((0.003 + h * 0.316 * (1 - t) ** 0.83) * (0.96 + 0.064 * sin(41 * t)))
    sweep(path, sizes, 10 if near else 6, 2, 0.51, 0.11)
    if near:
        sweep([p - x * d * 0.42 for p, d in zip(path, sizes)], [d * 0.15 for d in sizes], 6, 4)


def body(k, near):
    rng.seed(819 + k * 97)
    if k == 3:
        for i in range(9):
            a = i * 2 * pi / 9
            artery(a, rng.uniform(1.14, 2.25), rng.uniform(0.089, 0.133), True)
            lamella(a, 0.322, rng.uniform(0.48, 0.79), True)
            cyst(axis(a) * 0.293, 0.116, 0.324, True)
        cyst(0.093 * Z, 0.302, 0.856, True)
        for j in range(7):
            for sign in (-1, 1):
                path = []
                sizes = []
                for i in range(21):
                    t = i / 20
                    a = j * 2 * pi / 7 + sign * 0.58 * t
                    path.append(
                        axis(a) * (0.31 + 0.088 * sin(pi * t) - 0.178 * t**5) + Z * (0.055 + t * 0.828)
                    )
                    sizes.append(0.004 + 0.046 * (1 - t) ** 0.47)
                sweep(path, sizes, 8, 1 if sign < 0 else 2, 1, 0.084)
        return
    count = [7, 10, 5][k]
    for i in range(count):
        a = (i + rng.random() * 0.42) * 2 * pi / count
        artery(a, rng.uniform(1.06, 2.89), rng.uniform(0.066, 0.183), near)
    # A lymph nest with egg clutches, an open arterial knot, a defensive comb.
    count = [5, 0, 9][k]
    for i in range(count):
        lamella(i * 2 * pi / count, 0.22, rng.uniform(0.19, 0.52) * (0.71 if k == 0 else 1), near)
    for i in range([12, 3, 7][k]):
        r = rng.uniform(0.028, 0.125) * (1 if k != 1 else 0.63)
        cyst(axis(i * 2.399) * (0.068 * sqrt(i)), r, r * rng.uniform(1.5, 2.25), near)


for kind in range(4):
    for near in (True, False) if kind != 3 else (True,):
        verts, faces, attrs = [], [], []
        body(kind, near)
        name = ["nest", "knot", "comb", "runner"][kind] + ("" if near else "Far")
        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], faces)
        me.update()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(me)
        bm.free()
        for mat in mats:
            me.materials.append(mat)
        data = bytearray()
        for v, (k, u, t) in zip(me.vertices, attrs):
            data += struct.pack(
                "<3h3B", *[round(a * 10000) for a in v.co], k, round(255 * u), round(255 * t)
            )
        for f in me.polygons:
            f.use_smooth = True
            f.material_index = attrs[f.vertices[0]][0]
            data += struct.pack("<3H", *f.vertices)
        stream[name] = [len(verts), base64.b64encode(data).decode()]
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        ob.location.x = (kind - 1) * 4.2
        ob.hide_viewport = ob.hide_render = not near
        print(name, len(verts), len(me.polygons))
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Colony.blend"), compress=True)
(ROOT.parents[1] / "public/art/colony.js").write_text(
    "export default " + json.dumps(stream, separators=(",", ":")) + "\n"
)
