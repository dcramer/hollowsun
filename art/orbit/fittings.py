"""Kestrel pressure seals, utility cartridges and jump harness.

Dimensions in mm on the marine rest pose. Each module plugs into the
same two rails on the outside of the dorsal pressure vessel.
"""

import bpy, bmesh, sys, base64, json, struct
from pathlib import Path
from math import sin, cos, pi, copysign
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT.parent)]
import components as g
from occlusion import bake

out = ROOT.parents[1] / "public/art/meshes.js"
library = json.loads(out.read_text().split("export default ")[1])
black, iron, nickel, white, alloy, blue, ice, red, rust, orange = range(10)
palette = [
    0x131923,
    0x273342,
    0x586572,
    0xCFCFBD,
    0x939596,
    0x324451,
    0xB4E6FA,
    0xC24B24,
    0x56261E,
    0xF46A2B,
]
B = "body"
g.begin()


def case(c, p, d, edge=3, turn=(0, 0, 0)):
    g.slab(B, c, p, d, edge, turn)


def sweep(c, points, radii, n=16):
    g.loft(B, c, [(p, r, r) for p, r in zip(points, radii)], n)


def sleeve(c, p, axis, profile, n=24):
    a = V(axis).normalized()
    sweep(c, [V(p) + a * h for h, _ in profile], [r for _, r in profile], n)


def cord(c, a, b, d, r):
    g.arc(B, c, a, b, d, r, r, n=9, m=14)


def export(name, x):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(a * 0.001, b * 0.001, c * 0.001) for a, b, c in g.verts], [], g.faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.verts.index_update()
    raw = bytearray()
    colors = []
    for vertex, ao in zip(bm.verts, bake(bm)):
        i = g.binding[vertex.index][1]
        raw += struct.pack("<hhhBB", *[round(u * 10000) for u in vertex.co], i, ao)
        colors.append(
            [((palette[i] >> shift) & 255) / 255 * (1 - ao / 220) for shift in (16, 8, 0)] + [1.0]
        )
    for face in bm.faces:
        raw += struct.pack("<3H", *[v.index for v in face.verts])
    assert len(bm.verts) < 65536
    library[name] = [len(bm.verts), base64.b64encode(raw).decode("ascii")]
    print(name, len(bm.faces), "triangles", flush=True)
    bm.to_mesh(mesh)
    bm.free()
    for face in mesh.polygons:
        face.use_smooth = True
    attr = mesh.color_attributes.new("Pigment", "BYTE_COLOR", "POINT")
    for j, c in enumerate(colors):
        attr.data[j].color_srgb = c
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    ob.rotation_euler.x = pi / 2
    ob.location.x = x
    g.begin()


def helmet():
    # The gasket wraps around the lateral edges of the curved gold visor.
    for side in (-1, 1):
        for layer, width, depth, r in [
            (black, 1, 0, 6.2),
            (nickel, 1.045, -2, 2.65),
            (iron, 0.957, -4, 2.1),
        ]:
            pts = []
            radii = []
            for i in range(57):
                t = i * pi / 56
                x = side * 100 * width * max(0, sin(t)) ** 0.78
                h = 58 * width * copysign(abs(cos(t)) ** 0.78, cos(t))
                z = -248 + 0.00335 * x * x + 0.0061 * h * h + 37 * (x / 100) ** 10
                pts.append((x, 1799 + h, z + depth))
                radii.append(r * (1 + 0.33 * sin(t) ** 4))
            sweep(layer, pts, radii, 10)
        # Chamfered cheek catches, hinges, breathing filter channels.
        for c, u, r in [(black, 0, 23), (alloy, 2, 19), (iron, 5, 15), (nickel, 7, 9), (black, 9, 5)]:
            sleeve(c, (side * (119 + u), 1797, -101), (side, 0, 0), [(-6, r), (3, r), (5, r - 1.3)])
        case(black, (side * 24, 1701, -214), (30, 39, 12), 4, (0.08, -0.32 * side, 0.24 * side))
        for j in range(5):
            case(
                nickel,
                (side * (21 + j * 1.54), 1715 - 6.5 * j, -221),
                (24, 3.4, 6),
                1,
                (0, -0.29 * side, side * 0.24),
            )
        for off in (0, 11):
            case(
                orange,
                (side * (74 + off), 1852, -205 + off * 0.54),
                (6, 13, 4),
                1,
                (-0.25, -0.61 * side, -0.21 * side),
            )
    export("pressureSeal", -1.98)


def jet(x, y, z, r, a):
    # Annular cooling fins and a recessed graphite throat.
    base = (x, y, z)

    def band(mat, curve):
        sleeve(mat, base, a, [(t * r, w * r) for t, w in curve], 28)

    band(
        iron,
        [
            (-1.82, 0.31),
            (-1.55, 0.74),
            (-1.39, 0.82),
            (-0.51, 0.82),
            (-0.16, 0.71),
            (0.54, 0.7),
            (0.98, 0.99),
            (1.06, 0.99),
            (1.08, 0.84),
            (0.91, 0.77),
            (0.65, 0.54),
        ],
    )
    band(white, [(-1.54, 0.69), (-1.38, 0.87), (-1.26, 0.92), (-0.28, 0.92), (-0.18, 0.85)])
    band(orange, [(-0.67, 0.92), (-0.64, 0.945), (-0.43, 0.945), (-0.41, 0.925)])
    for i in range(4):
        h = 0.051 + i * 0.124
        band(nickel, [(h, 0.704), (h + 0.014, 0.812), (h + 0.084, 0.812), (h + 0.093, 0.698)])
    band(black, [(0.48, 0.52), (0.62, 0.54), (0.72, 0.61)])


def cartridge(k):
    for side in [-1, 1]:
        x = side * 136
        case(iron, (x, 1438, 278), (46, 246, 71), 11)
        case(nickel, (x, 1468, 313), (24, 181, 14), 5)
        for y in [1374, 1542]:
            case(black, (x, y, 303), (62, 24, 46), 5)
            sleeve(alloy, (x, y, 327), (0, 0, 1), [(-3, 7), (2, 7), (4, 5)], 8)
        cord(black, (x, 1520, 293), (side * 114, 1607, 362), (side * 66, 1550, 273), 8)
        if k == 0:
            jet(x, 1408, 336, 55, (side * 0.17, -1, 0.26))
            cord(nickel, (x, 1510, 325), (side * 85, 1508, 345), (side * 74, 1431, 267), 5)
        elif k == 1:
            # Fortify deploys a fan of nested ceramic deflectors.
            for j in range(4):
                y = 1328 + j * 69
                center = side * (130 + j * 6)
                rows = [
                    ((center, y + h, 332 + h * 0.21), r, d)
                    for h, r, d in [(0, 32, 9), (8, 59, 19), (56, 69, 25), (92, 54, 26), (99, 44, 19)]
                ]
                g.loft(B, white, rows, 18)
                case(orange, (center, y + 35, 362), (91, 12, 6), 2, (0.1, 0, 0.07 * side))
                case(iron, (center, y + 66, 369), (38, 9, 5), 2)
        elif k == 2:
            for u in (-1, 1):
                p = (x + u * 26, 1433, 337)
                sleeve(
                    white, p, (0, 1, 0), [(-101, 13), (-94, 22), (-79, 24), (71, 24), (86, 19), (94, 10)]
                )
                for y in (-71, 60):
                    sleeve(red, p, (0, 1, 0), [(y, 23), (y + 1, 25), (y + 14, 25), (y + 15, 23)])
            case(iron, (x, 1433, 354), (104, 92, 19), 6)
            for w, h in [(61, 20), (20, 61)]:
                case(red, (x, 1433, 365), (w, h, 5), 1)
        elif k == 3:
            for j in range(2):
                p = (x + 23 * side * j, 1490, 322 + j * 23)
                h = 364 - 93 * j
                sleeve(
                    iron,
                    p,
                    (0.081 * side, 1, 0.074),
                    [(-104, 12), (52, 12), (66, 8), (h - 44, 4.8), (h, 4.5)],
                    14,
                )
                sleeve(orange, p, (0.081 * side, 1, 0.074), [(h - 55, 6.2), (h - 25, 6)], 14)
            case(black, (x, 1441, 341), (78, 189, 57), 13)
            for j in range(10):
                case(alloy, (x, 1375 + 15 * j, 371), (57, 6, 11), 1.6, (0.19, 0, 0))
        else:
            cord(blue, (x, 1357, 285), (side * 210, 1734, 354), (side * 92, 1611, 225), 19)
            for j in range(3):
                p = (x, 1364 + 85 * j, 341)
                sleeve(black, p, (0, 0, 1), [(-45, 35), (-12, 41), (10, 42), (17, 37)])
                sleeve(alloy, p, (0, 0, 1), [(16, 35), (22, 34), (24, 28)])
                sleeve(blue, p, (0, 0, 1), [(21, 28), (27, 25), (32, 15)])
                sleeve(ice, p, (0, 0, 1), [(31, 12), (34, 11), (36, 7)])
    export("module" + str(k), 0.653 * (k - 2))


helmet()
for index in range(5):
    cartridge(index)
for s in [-1, 1]:
    case(iron, (208 * s, 1450, 259), (109, 289, 118), 21, (0, 0, -s * 0.152))
    jet(243 * s, 1447, 304, 83, (s * 0.32, -1, 0.13))
    cord(black, (s * 194, 1415, 294), (s * 277, 1720, 333), (s * 124, 1527, 212), 13)
    for j in range(4):
        case(nickel, (s * 251, 1465 + 19 * j, 257), (30, 9, 106), 4, (0.134, 0, s * 0.131))
export("jump", 2.06)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        area.spaces.active.shading.color_type = "VERTEX"
        area.spaces.active.region_3d.view_distance = 4.6
        area.spaces.active.region_3d.view_location = (0, 0, 1.49)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Fittings.blend"), compress=True)
out.write_text("export default " + json.dumps(library, separators=(",", ":")) + "\n")
