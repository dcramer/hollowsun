"""Kestrel EVA glove and sleeve, shared by first and third person.

The local assembly dimensions are millimetres. The Blender file uses metres.
The origin of the glove is inside the closed hand, the sleeve follows +Z.
"""

import base64, json, sys
from pathlib import Path
from math import pi, sin, cos
import bpy

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import components as s
import workshop as w
from workshop import np

rubber = 0x141A23
fabric = 0x283443
ceramic = 0x9BA3A0
frame = 0x2B3945
orange = 0xC35022
rim = 0x566470
B = "body"


def strip(color, rows, exp=0.67, coat=0):
    # Tailored section with changing roll and camber along the forearm.
    p, f = [], []
    n = 24

    def curve(x):
        return abs(x) ** exp * (1 if x > 0 else -1)

    for z, x, y, a, b, camber in rows:
        base = len(p)
        for i in range(n):
            t = i * 2 * pi / n
            d = curve(cos(t))
            p.append((x + a * d, y + b * curve(sin(t)) - camber * d * d, z))
            if base:
                j = base + i
                m = base + (i + 1) % n
                f.append((j - n, m - n, m, j))
    f.extend((tuple(reversed(range(n))), tuple(range(len(p) - n, len(p)))))
    s.add(B, color, p, f, coat)


def glove():
    s.begin()
    strip(
        fabric,
        [
            (-49, 31, 4, 7, 11, 0),
            (-41, 32, 4, 16, 30, 0),
            (-16, 33, 2, 21, 37, 0),
            (14, 31, 0, 22, 41, 0),
            (39, 29, 0, 19, 35, 0),
            (60, 28, -5, 13, 24, 0),
        ],
        0.81,
        6,
    )
    s.loft(B, rubber, [((32, -8, 15), 24, 35), ((28, -9, 43), 28, 34), ((18, -9, 70), 19, 31)], 20, 6)
    # The four digits curl to different lengths. The little finger is
    # furthest from the index and tucked further under the palm.
    for j in range(4):
        z = -34 + j * 22.4
        u = [0, 2, 1, -4][j]
        y = -14 - u
        r = [11, 12, 11.6, 10.5][j]
        path = [
            (37, 9, z),
            (41, y, z),
            (34, y - 15, z),
            (22, y - 22, z),
            (6, y - 24, z),
            (-12, y - 21, z),
            (-25 - u, y - 13, z),
            (-31 - u, y, z - 1),
            (-29 - u, y + 10, z - 2),
        ]
        s.loft(
            B, fabric, [(p, r * (1 - 0.035 * i), r * (1.12 - 0.041 * i)) for i, p in enumerate(path)], 14, 6
        )
        # Overlapping joint guards and exposed reinforced folds.
        s.arc(B, frame, (49, y + 3, z), (53, y - 13, z), (31, y - 28, z), 10, 6, 0.88, 12, 10)
        s.arc(B, rubber, (31, y - 27, z), (15, y - 36, z), (5, y - 34, z), 7, 6, 1.27)
        s.arc(B, frame, (-30 - u, y - 14, z), (-42 - u, y - 6, z), (-37 - u, y + 11, z - 1), 8, 4, 1.18)
        s.shell(B, rubber, (47, y + 6, z), (12, 16, 11))
        s.shell(B, ceramic, (52, y + 5, z), (8, 12, 9))
        s.bonecase(B, rubber, (58, y + 5, z), (60, y + 5, z), 2.81, n=8)
        for i in range(3):
            a = y + 16 + i * 3.5
            s.arc(B, rubber, (46, a, z - 8), (56, a, z), (48, a, z + 8), 1.64, 1.25)
    s.loft(
        B,
        rubber,
        [
            ((x, y, z), r, r * 0.85)
            for x, y, z, r in [
                (27, 5, 43, 21),
                (40, 17, 18, 21),
                (41, 35, -7, 18),
                (34, 42, -23, 16),
                (18, 43, -43, 14),
                (8, 39, -49, 11),
                (2, 37, -50, 5),
            ]
        ],
        16,
        6,
    )
    s.arc(B, frame, (54, 13, 14), (61, 32, -6), (46, 43, -32), 8, 6, 1.3)
    s.arc(B, rubber, (50, 39, -17), (39, 57, -30), (16, 52, -48), 7, 3, 1.33)
    for j in range(5):
        s.arc(
            B,
            rim,
            (53, 20 + 3 * j, 13 - 5 * j),
            (59, 22 + 3 * j, 10 - 5 * j),
            (53, 28 + 3 * j, 8 - 5 * j),
            1.1,
            1.04,
        )


def sleeve():
    s.begin()
    # The shell leaves both ends of the pressure gaiter free to flex.
    strip(
        fabric,
        [
            (-16, 0, 0, 33, 31, 0),
            (22, 0, 0, 43, 42, 0),
            (79, 0, 0, 53, 51, 0),
            (140, 0, 0, 65, 56, 0),
            (245, 0, 0, 70, 68, 0),
            (302, 0, 0, 64, 61, 0),
            (343, 0, 0, 77, 68, 0),
        ],
        0.92,
        6,
    )
    for i, z in enumerate([-3, 11, 23, 34, 44, 267, 287, 300, 312, 325]):
        a = 40 + min(29, z * 0.164)
        strip(
            rubber if i != 2 else rim,
            [
                (z - 6, 0, 0, a, a - 3, 0),
                (z - 4, 0, 0, a + 6, a + 2, 0),
                (z, 0, 0, a + 7, a + 2, 0),
                (z + 6, 0, 0, a, a - 3, 0),
            ],
            0.9,
        )
    for side in [-1, 1]:
        strip(
            frame,
            [
                (39, side * 36, 1, 8, 27, 7),
                (64, side * 46, 0, 13, 44, 8),
                (159, side * 55, -1, 17, 57, 4),
                (212, side * 56, -4, 18, 53, 9),
                (249, side * 53, 4, 13, 31, 9),
            ],
            0.68,
        )
        s.arc(B, rubber, (side * 48, 8, 39), (side * 77, 17, 96), (side * 69, -4, 241), 5, 3)
        for i in range(5):
            s.slab(B, rubber, (side * 71, 0, 154 + i * 11), (5, 38, 5), 1.65, (0.28, 0, 0))

    def housing(c, rows):
        strip(c, [(z, 0, y, a, b, d) for z, y, a, b, d in rows], 0.46)

    housing(
        rubber,
        [
            (48, 41, 24, 10, 5),
            (60, 41, 49, 21, 9),
            (172, 54, 63, 23, 18),
            (251, 58, 57, 19, 16),
            (274, 58, 27, 14, 8),
        ],
    )
    housing(
        0x414E5D,
        [
            (47, 48, 22, 6, 7),
            (56, 51, 43, 13, 11),
            (97, 56, 53, 18, 14),
            (182, 61, 64, 16, 22),
            (241, 62, 60, 16, 19),
            (265, 63, 38, 15, 13),
            (271, 63, 13, 11, 5),
        ],
    )
    housing(
        orange, [(111, 60, 59, 14, 17), (113, 60, 61, 17, 17), (129, 61, 63, 17, 18), (132, 61, 61, 13, 19)]
    )
    housing(
        rubber, [(136, 61, 61, 15, 18), (137, 61, 62, 17, 18), (140, 61, 62, 17, 18), (141, 61, 61, 15, 18)]
    )
    housing(
        frame,
        [
            (68, 65, 30, 10, 8),
            (72, 68, 39, 11, 6),
            (184, 71, 48, 12, 9),
            (208, 73, 44, 13, 8),
            (256, 75, 26, 9, 7),
            (257, 75, 22, 7, 7),
        ],
    )
    for d in [-1, 1]:
        s.arc(B, rim, (d * 38, 65, 71), (d * 58, 78, 183), (d * 33, 78, 247), 3.7, 2.52)
        # Recessed gasket with individual lacing loops along either rail.
        s.arc(B, rubber, (d * 35, 69, 67), (d * 52, 80, 129), (d * 37, 82, 209), 3.37, 3.34)
        for j in range(12):
            z = 89 + j * 6.5
            x = 39.5 + j * 0.38
            y = 73 + j * 0.73
            s.slab(B, frame, (d * x, y, z), (9, 5, 3.2), 1.21, (-0.09, d * 0.04, -d * 0.35))
        for z, x, y in [(82, 34, 73), (172, 42, 78), (208, 39, 78), (246, 27, 78)]:
            s.bonecase(B, rubber, (d * x, y - 4, z), (d * x, y + 4, z), 5.1, n=12)
            s.bonecase(B, rim, (d * x, y + 2, z), (d * x, y + 5, z), 3.13, n=6)
            s.slab(B, rubber, (d * x, y + 4.8, z), (1, 1, 5), 0.12, (0, 0.73, 0))
    # Recessed glass. The coordinate frame is shared with the wrist readout.
    s.slab(B, rubber, (0, 80, 127), (65, 15, 112), 5.58)
    s.slab(B, rim, (0, 85, 102), (57, 7, 48), 2.6)
    s.slab(B, 0x040A11, (0, 88, 101), (50, 4, 40), 0.83, coat=5)
    for i in range(6):
        s.slab(B, orange if i == 0 else rim, (7 * i - 18, 87, 133), (5.3, 3, 5), 1)
    for i in range(8):
        z = 143 + i * 4
        s.slab(B, frame, (0, 87, z), (49 - 1.5 * i, 4, 2.69), 1, (-0.37, 0, 0))
    for i in range(6):
        z = 200 + i * 7
        s.slab(B, rubber, (0, 85, z), (51 - 4 * i, 4, 3.14), 1.3, (-0.32, 0, 0))


def export(name, build, offset, targets):
    build()
    w.origins[5] = offset
    w.height[5] = 0.137 if build == glove else 0.302
    w.voxel[5] = 0.00083 if build == glove else 0.00134
    xyz = np.asarray(s.verts, dtype="f") * 0.001
    bones, c, mask = np.array(s.binding, dtype="i").T
    color = (c[:, None] >> np.array([16, 8, 0])) & 255
    total = 0
    parts = []
    for layer, target in zip(["Dermis", "Pressure suit"], targets):
        polys = [p for i, j, k in s.regions if k == layer for p in s.faces[i:j]]
        used = np.unique([v for p in polys for v in p])
        ids = np.zeros(len(xyz), int)
        ids[used] = np.arange(len(used))
        local = [tuple(ids[v] for v in p) for p in polys]
        pos, f, col, coat, n, _, _ = w.surface(
            5, name, layer, xyz[used], local, bones[used], color[used], mask[used], target
        )
        if layer == "Dermis":
            coat[:] = 2
        parts.append((pos, f + total, col, coat, n))
        total += len(pos)
    p, f, c, m, n = [np.concatenate(a) for a in zip(*parts)]
    obj = w.geometry(name, p, f, w.game, 5)
    w.pigment(obj.data, c)
    obj.data.normals_split_custom_set_from_vertices(n.tolist())
    obj.data.use_auto_smooth = True
    # Render only the local hands at first-person density. Keep the
    # original coordinates, pivot and finish for the remote assemblies.
    low, tris, sample = w.reduce_patch(p, f, 5400 if build == glove else 7300)
    return (pack(name, p, f, c, m, n), pack(name + " field", low, tris, c[sample], m[sample], n[sample]))


def pack(name, p, f, c, m, n):
    total = len(p)
    assert total < 65535 and np.max(abs(p)) < 0.54
    raw = np.empty((total, 14), "u1")
    raw[:, :6] = np.rint(p * 60000).astype("<i2").view("u1").reshape(-1, 6)
    raw[:, 6:9] = np.clip(c, 0, 255)
    raw[:, 9] = m
    raw[:, 10:13] = np.rint(n * 127).astype("i1").view("u1")
    raw[:, 13] = 0
    print(name, total, len(f))
    return [total, base64.b64encode(raw.tobytes() + f.astype("<u2").tobytes()).decode()]


pairs = [export("Glove", glove, 0.092, (13500, 11600)), export("Sleeve", sleeve, -0.102, (6400, 21200))]
assets = [glove for lod in zip(*pairs) for glove in lod]
for collection in [w.sculpts, w.guides, w.joints]:
    collection.hide_viewport = collection.hide_render = True
bpy.context.view_layer.objects.active = None
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.color_type = "VERTEX"
            space.shading.show_cavity = True
            space.region_3d.view_distance = 0.57
            space.region_3d.view_location = (0, -0.108, 0)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Gauntlets.blend"), compress=True)
(ROOT.parents[1] / "public/art/gauntlets.js").write_text(
    "export default " + json.dumps(assets, separators=(",", ":")) + "\n"
)
