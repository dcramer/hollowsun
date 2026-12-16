"""Shared Blender surfaces for the pressure gloves and station machinery."""

import bpy, bmesh, base64, json, math
from mathutils import Vector as V, Euler
from math import pi, sin, cos
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if not bpy.app.background:
    raise RuntimeError("Open the exporter in a fresh background Blender process")
bpy.ops.wm.read_factory_settings(use_empty=True)

black = 0x16202C
joint = 0x293646
graphite = 0x40516A
white = 0xD6D9CF
trim = 0x99A9B1
orange = 0xF95317


def begin():
    global verts, faces, binding, regions
    regions = []
    verts = []
    faces = []
    binding = []


def add(b, c, points, polys, coat=0):
    assert b == "body"
    start = len(verts)
    verts.extend(points)
    binding.extend([(0, c, coat)] * len(points))
    region = "Dermis" if coat == 6 else "Pressure suit"
    regions.append((len(faces), len(faces) + len(polys), region))
    faces.extend([tuple(i + start for i in f) for f in polys])


def slab(b, c, p, size, bevel=0.012, turn=(0, 0, 0), coat=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = V([v.co[i] * size[i] for i in range(3)])
    if bevel:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, min(size) * 0.42),
            segments=2,
            affect="EDGES",
            profile=0.62,
        )
    bm.verts.index_update()
    t = Euler(turn).to_matrix()
    add(
        b, c, [t @ v.co + V(p) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], coat
    )
    bm.free()


def loft(b, c, sections, n=16, coat=0):
    # Rotate the local ring basis with the spine to prevent twists.
    pts = []
    polys = []
    path = [V(p) for p, _, _ in sections]
    for j, (p, a, h) in enumerate(sections):
        tangent = (path[min(j + 1, len(path) - 1)] - path[max(0, j - 1)]).normalized()
        if not j:
            x = V((0, 0, 1)) if abs(tangent.x) > 0.88 else V((1, 0, 0))
        y = tangent.cross(x).normalized()
        x = y.cross(tangent)
        for i in range(n):
            t = 2 * pi * i / n
            pts.append(path[j] + x * (a * cos(t)) + y * (h * sin(t)))
            if j:
                k = n * (j - 1) + i
                l = n * (j - 1) + (i + 1) % n
                polys.append((k, l, l + n, k + n))
    polys.extend([tuple(reversed(range(n))), tuple(range(len(pts) - n, len(pts)))])
    add(b, c, pts, polys, coat)


def shell(b, c, p, r, coat=0, n=16):
    x, y, z = p
    a, h, d = r
    count = max(6, n // 2)
    rings = []
    for i in range(count + 1):
        t = pi * (i / count - 0.5) * 0.991
        rings.append(((x, y + h * sin(t), z), a * cos(t), d * cos(t)))
    loft(b, c, rings, n, coat)


def bonecase(b, c, p, q, a, d=None, n=14, coat=0):
    if d is None:
        d = a
    loft(
        b,
        c,
        [
            (V(p).lerp(V(q), t), w * r, w * r)
            for t, w, r in [(0, 0.78, a), (0.08, 1, a), (0.88, 1, d), (1, 0.82, d)]
        ],
        n,
        coat,
    )


def arc(b, c, p, r, q, w, h=0, ratio=1, n=10, m=9, coat=0):
    def spline(t):
        return V(p).lerp(V(r), t).lerp(V(r).lerp(V(q), t), t)

    loft(
        b,
        c,
        [
            (spline(i / m), max(0.0004, w + (h - w) * i / m) * ratio, max(0.0004, w + (h - w) * i / m))
            for i in range(m + 1)
        ],
        n,
        coat,
    )
