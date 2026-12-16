"""Kestrel inspection light. Run blender -b --factory-startup -P art/orbit/lamp.py.
Author in the equipment frame, looking out of the front glass towards -Z.
"""

from pathlib import Path
import base64
import struct
from math import pi, sin, cos

import bpy

ROOT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = []
for name, rgb in [
    ("Cerakote", 0x344456),
    ("Gasket", 0x101723),
    ("Machined", 0x8796A0),
    ("Rescue", 0xE1531C),
    ("Shell", 0xABB2AB),
    ("Glass", 0x174358),
    ("Reflector", 0xD1DEE5),
    ("Lens", 0xCCE7FF),
    ("Tell-tale", 0x47DEEB),
]:
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [((rgb >> i & 255) / 255) ** 2.2 for i in (16, 8, 0)] + [1]
    mat.metallic = 0.35
    mat.roughness = 0.46
    palette.append((mat, rgb))


def finish(obj, name, mat, cut=0):
    obj.name = name
    obj.data.materials.append(palette[mat][0])
    if cut:
        if hasattr(obj.data, "use_auto_smooth"):
            obj.data.use_auto_smooth = True
        for poly in obj.data.polygons:
            poly.use_smooth = True
        mod = obj.modifiers.new("Rolled edges", "BEVEL")
        mod.width = cut
        mod.segments = 2
        mod.harden_normals = True
        obj.modifiers.new("Face planes", "WEIGHTED_NORMAL").keep_sharp = True
    return obj


def block(name, mat, x, y, z, w, h, d, r=0):
    bpy.ops.mesh.primitive_cube_add(location=(x, y, z))
    obj = bpy.context.object
    obj.dimensions = w, h, d
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, r)


def disc(name, mat, x, y, z, r, d, cut=0, n=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=d, location=(x, y, z))
    return finish(bpy.context.object, name, mat, cut)


def turn(name, mat, profile, n=36):
    vertices, faces = [], []
    for j, (r, z) in enumerate(profile):
        for i in range(n):
            a = 2 * pi * i / n
            vertices.append((r * cos(a), r * sin(a), z))
            if j:
                p = n * (j - 1) + i
                q = n * (j - 1) + (i + 1) % n
                faces.append((p, q, q + n, p + n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, name, mat)


# Three overlapping armour leaves wrap the power cell. The tool-side
# bracket and its floating insert follow the same frame as the housing.
block("Cell", 1, 0, 0, 90, 48, 49, 96, 7)
block("Bridge", 0, 25, -7, 95, 41, 32, 91, 4)
block("Interface", 1, 40, -8, 95, 14, 35, 84, 2)
block("Shell", 4, 0, 1, 78, 54, 52, 82, 8)
block("Heat shield", 0, 0, 1, 81, 56, 48, 63, 6)
block("Crown", 1, 0, 25, 84, 29, 6, 66, 2)
block("Insignia", 3, 0, 28, 100, 20, 1, 23, 0.35)
for i in range(4):
    block("Radiator", 2, 0, 28, 60 + i * 7, 21, 2, 3, 0.8)
    block("Louvre", 1, -28, 0, 62 + i * 12, 2, 26, 7, 0.9).rotation_euler.x = 0.24
for i in range(3):
    block("Index", 4, 0, 28.6, 93 + i * 4, 13 - i * 3, 0.3, 1.8)
block("Waist", 3, 0, 1, 116, 55, 53, 9, 3)
block("Tail", 0, 0, 1, 132, 53, 53, 23, 6)
block("Recess", 1, 0, 1, 143, 45, 44, 6, 2)
disc("Seal", 2, 0, 0, 146, 15.5, 4, 1)
disc("Switch", 1, 0, 0, 148, 13, 5, 1.5, 16)
disc("Inlay", 0, 0, 0, 150, 10, 3, 0.5, 12)
block("Status socket", 1, 0, 19.5, 145, 29, 7, 6, 2)
block("Status", 8, 0, 19.5, 148.3, 23, 3.6, 1, 0.4)
for x in [-1, 1]:
    for y in [-1, 1]:
        disc("Captive", 2, x * 17, y * 15, 146, 2.55, 2, 0.3, 10)
        disc("Hex", 1, x * 17, y * 15, 147, 1.45, 0.5, 0, 6)
for y in [-1, 1]:
    block("Switch mark", 2, 0, 5 * y, 151.5, 7, 1.2, 0.25)

# Separate rubber lip, bare rim, recessed reflector and convex emitter.
turn("Barrel", 0, [(22, 2), (27, 2), (30, 6), (30, 23), (26, 33), (26, 50)])
turn("Bead", 2, [(21, 5), (22, 0.6), (26, 0.6), (28, 2), (28, 6)])
turn("Bumper", 1, [(21, 5), (21, -0.2), (22, -1.3), (28, -1.3), (31, 1), (31, 6), (30, 7)])
turn("Copper", 3, [(29, 7), (30.5, 7), (30.5, 12), (29, 12)])
turn("Reflector", 6, [(8, 12), (17, 5), (19, 1.4), (21, 1.4), (21, 4)])
turn("Glass", 5, [(12, 7), (15, 5), (17, 4), (18, 5)])
turn("Lamp", 7, [(0.01, 1.2), (6, 1.65), (11, 2.5), (16, 4.6)])
disc("Diode", 6, 0, 0, 9, 12, 1)
for i in range(18):
    a = i * 2 * pi / 18
    block("Grip", 1, 30 * cos(a), 30 * sin(a), 18.5, 3, 6, 11, 0.85).rotation_euler.z = a
for i in range(3):
    turn("Fin", 1, [(26, 27 + i * 5), (28.5, 28 + i * 5), (28.5, 30 + i * 5), (26, 31 + i * 5)], 24)

bpy.ops.object.select_all(action="DESELECT")
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Lamp.blend"), compress=True)
# Interleave signed positions, split normals and a material index. The
# player and observer both use this same mesh with independent lamp states.
vertices, indices = {}, []
graph = bpy.context.evaluated_depsgraph_get()
for base in bpy.context.scene.objects:
    obj = base.evaluated_get(graph)
    mesh = obj.data
    mesh.calc_loop_triangles()
    if hasattr(mesh, "calc_normals_split"):
        mesh.calc_normals_split()
    rotation = obj.matrix_world.to_3x3()
    m = next(i for i, (mat, _) in enumerate(palette) if mat == base.data.materials[0])
    for tri in mesh.loop_triangles:
        for i in tri.loops:
            loop = mesh.loops[i]
            p = obj.matrix_world @ mesh.vertices[loop.vertex_index].co
            n = rotation @ loop.normal
            key = struct.pack("<3h3bB", *(round(c * 100) for c in p), *(round(c * 127) for c in n), m)
            indices.append(vertices.setdefault(key, len(vertices)))
data = b"".join(vertices) + struct.pack(f"<{len(indices)}H", *indices)
(ROOT.parent.parent / "public/art/lamp.js").write_text(
    "// Generated from art/orbit/lamp.py\n"
    f'export const count={len(vertices)}, colors={[c for _, c in palette]}, data="{base64.b64encode(data).decode()}"\n'
)
print(len(vertices), len(indices) // 3, "triangles")
