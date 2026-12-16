"""Clay lighting check of the actual high-resolution surfaces, before export."""

from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent
if not bpy.app.background:
    raise RuntimeError("Render with blender -b -P art/orbit/study.py")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.render.resolution_x = 1800
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.cycles.samples = 80
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.world = bpy.data.worlds.new("Workshop")
scene.world.color = (0.022, 0.03, 0.042)

clay = bpy.data.materials.new("Clay")
clay.use_nodes = True
bsdf = clay.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (0.29, 0.32, 0.36, 1)
bsdf.inputs["Roughness"].default_value = 0.59
for name, x, y, z, angle in [
    ("Vanguard", 0.363, 0.37, 0, 0.79),
    ("Ravager", -0.912, -0.008, 0.313, -0.917),
]:
    with bpy.data.libraries.load(str(root / "Sculpts" / (name + ".blend"))) as (src, dst):
        dst.objects = list(src.objects)
    objects = list(dst.objects)
    if name == "Vanguard":
        with bpy.data.libraries.load(str(root / "Fittings.blend")) as (src, dst):
            dst.objects = ["pressureSeal", "module0"]
        objects.extend(dst.objects)
    for mesh in objects:
        scene.collection.objects.link(mesh)
        mesh.location = (x, y, z)
        mesh.rotation_euler.z = angle
        mesh.data.materials.clear()
        mesh.data.materials.append(clay)


def place(data, location, focus):
    obj = bpy.data.objects.new(data.name, data)
    obj.location = location
    obj.rotation_euler = (Vector(focus) - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(obj)
    return obj


cam = bpy.data.cameras.new("Portrait")
cam.type = "ORTHO"
cam.ortho_scale = 1.911
scene.camera = place(cam, (0, 5, 2.315), (0, 0.45, 1.574))
for location, kilowatts, size, color in [
    ((0.39, 1.58, 3.68), 0.126, 1.36, (1, 0.913, 0.79)),
    ((-1.8, -1, 2.34), 0.193, 0.78, (0.48, 0.75, 1)),
    ((1.23, -0.53, 2.72), 0.127, 0.55, (0.59, 0.73, 1)),
    ((0.04, 1.9, 1.15), 0.008, 1.8, (0.8, 0.87, 0.99)),
]:
    area = bpy.data.lights.new("Softbox", "AREA")
    area.energy = kilowatts * 1000
    area.size = size
    area.color = color
    place(area, location, (0, 0.5, 1.54))

scene.render.filepath = str(root.parents[1] / "docs/station/clay.png")
bpy.ops.render.render(write_still=True)
