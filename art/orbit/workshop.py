"""Blender modelling and baking tools shared by the six Kestrel characters."""

import os, sys
from pathlib import Path

if os.environ.get("ORBIT_SITE"):
    sys.path.append(os.environ["ORBIT_SITE"])
import bpy
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.ndimage import map_coordinates
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin, cos, pi, sqrt
import fast_simplification


def collection(name, hidden=False):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    c.hide_render = c.hide_viewport = hidden
    return c


game = collection("01  |  Field meshes")
sculpts = collection("02  |  High resolution masters")
guides = collection("03  |  Modelling cages")
joints = collection("04  |  Armatures")
origins = [-5.68, -1.17, -3.99, 1.83, 5.31, -2.64]
height = [0.66, 1.6, 1.63, 1.96, 3.54, 1.94]
# Metres per voxel for the muscular layer. Teeth, antennae, rigid armour,
# wing membranes and the mineral carapace are separate subdivision surfaces.
voxel = [0.0023, 0.0053, 0.0053, 0.0038, 0.0106, 0.0038]


def geometry(name, p, f, parent, k):
    me = bpy.data.meshes.new(name)
    me.from_pydata(p.tolist(), [], f.tolist() if isinstance(f, np.ndarray) else f)
    me.update()
    ob = bpy.data.objects.new(name, me)
    parent.objects.link(ob)
    ob.rotation_euler.x = pi / 2
    ob.location.x = origins[k]
    return ob


def transfer(me, channel="co"):
    data = np.empty((len(me.vertices), 3), np.float32)
    me.vertices.foreach_get(channel, data.ravel())
    return data


def triangles(me):
    me.calc_loop_triangles()
    a = np.empty((len(me.loop_triangles), 3), np.int32)
    me.loop_triangles.foreach_get("vertices", a.ravel())
    return a


def normalize(v):
    return v / np.maximum(1e-8, np.linalg.norm(v, axis=1, keepdims=True))


def pigment(me, col):
    attr = me.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="POINT")
    rgba = np.ones((len(col), 4), np.float32)
    rgba[:, :3] = np.clip(col / 255, 0, 1)
    attr.data.foreach_set("color_srgb", rgba.ravel())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), dtype=bool))
    if not bpy.data.materials.get("Field pigments"):
        mat = bpy.data.materials.new("Field pigments")
        mat.use_nodes = True
        vc = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Pigment"
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Roughness"].default_value = 0.54
        mat.node_tree.links.new(vc.outputs[0], bsdf.inputs[0])
    me.materials.append(bpy.data.materials["Field pigments"])


def neighbour_operator(f, n):
    row = f.ravel()
    col = np.roll(f, 1, axis=1).ravel()
    a = csr_matrix((np.ones(len(row), np.float32), (row, col)), shape=(n, n))
    a = a + a.T
    a.data *= np.repeat(1 / np.maximum(1, a.sum(axis=1).A1), np.diff(a.indptr))
    return a


def noise(p, scale, seed, order=1):
    # Tile only the noise lattice. All cuts stay attached in model space.
    rng = np.random.default_rng(seed)
    grid = rng.uniform(-1, 1, size=(57, 57, 57)).astype("f")
    return map_coordinates(grid, (p * scale).T, order=order, mode="grid-wrap")


def apply(ob, modifier):
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def reduce_patch(q, fhi, target):
    if len(fhi) <= target:
        return q, fhi, np.arange(len(q))
    scale = 100 / max(np.ptp(q, axis=0).max(), 0.001)
    low, faces, history = fast_simplification.simplify(
        q * scale, fhi, target_count=target, agg=6, return_collapses=True
    )
    low /= scale
    # Build each surviving vertex's exact collapse ancestry. Fast quadric
    # simplification compacts the final representatives in source order.
    parent = np.arange(len(q), dtype="i")
    parent[history[:, 1]] = history[:, 0]
    while not np.array_equal(parent, parent[parent]):
        parent = parent[parent]
    top = parent[fhi]
    live = top[(top[:, 0] != top[:, 1]) & (top[:, 1] != top[:, 2]) & (top[:, 0] != top[:, 2])]
    survivors = np.unique(live)
    assert len(survivors) == len(low), (len(low), len(survivors))
    dest = np.searchsorted(survivors, parent)
    ok = parent == survivors[np.minimum(len(survivors) - 1, dest)]
    members = np.where(ok)[0]
    # Choose a master sample from the same patch, including at thin
    # membranes, seams and overlapping leg guards.
    delta = q[members] - low[dest[members]]
    d2 = (delta * delta).sum(axis=1)
    closest = np.full(len(low), np.inf)
    np.minimum.at(closest, dest[members], d2)
    pick = members[d2 == closest[dest[members]]]
    master = survivors.copy()
    master[dest[pick]] = pick
    return low, faces, master


def reduce_plates(q, fhi, slot, target):
    # Square root of area balances the small instrument insets against
    # large shell panels. Retain a floor even for a very small tooth.
    labels = np.rint(slot).astype("i")[fhi[:, 0]]
    order = labels.argsort(kind="stable")
    spans = np.cumsum(np.bincount(labels))
    panels = np.split(fhi[order], spans[:-1])
    size = np.array([len(a) for a in panels])
    a, b, c = q[fhi].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    priority = np.bincount(labels, weights=area) ** 0.39 * size**0.28
    cap = np.minimum(size, 34)
    while cap.sum() < target:
        live = np.where(size > cap, priority, 0)
        extra = np.floor((target - cap.sum()) * live / live.sum()).astype(int)
        if not extra.any():
            break
        cap = np.minimum(size, cap + extra)
    out = []
    total = 0
    for patch, budget in zip(panels, cap):
        ids, flat = np.unique(patch.ravel(), return_inverse=True)
        low, faces, master = reduce_patch(q[ids], flat.reshape(-1, 3), int(budget))
        assert len(faces) > 0
        out.append((low, faces + total, ids[master]))
        total += len(low)
    return [np.concatenate(a) for a in zip(*out)]


def surface(k, name, layer, p, f, bones, col, finish, target):
    cage = geometry(name + " • " + layer + " • cage", p, f, guides, k)
    # Preserve the cage and its pigment separately so an artist can go
    # back to the unmerged muscle bellies or adjust an individual tooth.
    ob = cage.copy()
    ob.data = cage.data.copy()
    ob.name = name + " • " + layer + " • sculpt"
    sculpts.objects.link(ob)
    pigment(cage.data, col)
    skin = layer == "Dermis"
    if skin:
        bpy.context.view_layer.objects.active = ob
        me = ob.data
        me.remesh_voxel_size = voxel[k]
        me.remesh_voxel_adaptivity = 0
        me.use_remesh_preserve_volume = True
        bpy.ops.object.voxel_remesh()
        mod = ob.modifiers.new("Blend muscle insertions", "SMOOTH")
        mod.factor = 0.79
        mod.iterations = [6, 11, 13, 7, 11, 8][k]
        apply(ob, mod)
    else:
        # Carry one provenance ID per connected shell through Catmull-Clark.
        # A nearest position search would confuse two parts in contact.
        from scipy.sparse.csgraph import connected_components

        _, components = connected_components(neighbour_operator(triangles(ob.data), len(p)))
        _, representative = np.unique(components, return_index=True)
        field = ob.data.attributes.new("Provenance", "FLOAT", "POINT")
        field.data.foreach_set("value", components.astype("f"))
        mod = ob.modifiers.new("Limit surface", "SUBSURF")
        mod.levels = 2 if k in [0, 3, 5] else 1
        mod.subdivision_type = "CATMULL_CLARK"
        apply(ob, mod)
    me = ob.data
    q = transfer(me)
    fhi = triangles(me)
    norm = transfer(me, "normal")
    if skin:
        near = cKDTree(p).query(q, workers=6)[1]
    else:
        slot = np.empty(len(q), np.float32)
        me.attributes["Provenance"].data.foreach_get("value", slot)
        near = representative[np.rint(slot).astype("i")]
    rgb = col[near].astype("f")
    op = neighbour_operator(fhi, len(q))
    unit = height[k]
    # Sculpt broad fascia and raised, branching tension lines in the
    # direction of the muscles. Smooth the colour, not the resulting folds.
    if skin:
        for _ in range(9):
            rgb = 0.32 * rgb + 0.68 * (op @ rgb)
        offset = noise(q, 9 / unit, 134)
        grain = noise(q, 83 / unit, 91)
        phase = noise(q, 21 / unit, 25)
        field = noise(q, [15, 23, 11] / np.float32(unit), 152) + 0.11 * grain
        fold = np.exp(-15 * field**2)
        muscle = noise(q, [23, 8, 14] / np.float32(unit), 84)
        cord = np.exp(-42 * (muscle - 0.132 * phase) ** 2)
        lines = np.sin(q[:, 1] * (197 / unit) + 4.1 * offset + phase * 2.71)
        belly = 1 - np.abs(norm[:, 1])
        cut = (
            offset * 0.0036
            + phase * 0.0015
            + 0.00047 * grain
            - 0.0028 * fold
            + cord * 0.0016
            + 0.00094 * lines * belly
        )
        q += norm * (unit * cut[:, None])
        # Dry dorsal ridges contrast with the inner limb and lower abdomen.
        rgb *= (
            0.97
            + 0.144 * offset
            + 0.116 * phase
            - 0.146 * fold
            + 0.061 * lines
            + 0.053 * grain
            + 0.08 * cord
        )[:, None]
        depth = op @ q - q
        curvature = (depth * norm).sum(1) / voxel[k]
        rgb *= np.clip(1.0 - curvature * 0.98, 0.52, 1.19)[:, None]
    elif k != 5:
        # Keep the lens and the eyes smooth. Shallow sculpt striations track
        # the long axis of each species instead of repeating along the view.
        edge = noise(q, [17, 14, 11] / np.float32(unit), 132)
        marks = noise(q, [61, 35, 39] / np.float32(unit), 98)
        scale = [0.0014, 0.0017, 0.0012, 0.0008, 0.0019, 0][k]
        grooves = np.sin(q[:, 2] * 174 / unit + edge * 3.4 + q[:, 1] * 126 / unit)
        mask = finish[near] != 3
        q += norm * ((0.83 * edge + 0.38 * marks + 0.18 * grooves) * scale * unit * mask)[:, None]
        rgb *= (1 + (0.12 * edge + 0.069 * marks + 0.041 * grooves) * mask)[:, None]
    me.vertices.foreach_set("co", q.ravel())
    me.update()
    pigment(me, rgb)
    norm = transfer(me, "normal")
    print(name, layer, "master", len(fhi), flush=True)
    # Each rigid piece must survive on its own. Competing for one error
    # threshold across all scales can erase whole claws, teeth and sockets.
    if skin:
        low, faces, master = reduce_patch(q, fhi, target)
    else:
        low, faces, master = reduce_plates(q, fhi, slot, target)
    # Discard quantisation slivers and vertices left behind by the collapse.
    rounded = np.rint(low * 7000)
    tri = rounded[faces]
    cross = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    faces = faces[np.any(cross, axis=1)]
    used, rev = np.unique(faces.ravel(), return_inverse=True)
    low = low[used]
    faces = rev.reshape(-1, 3)
    high = master[used]
    if not skin:
        assert len(np.unique(near[high])) == len(representative), name
    coat = finish[near[high]]
    if skin:
        coat[:] = 6 if k == 5 else 0
    colors = rgb[high]
    # Weight diffusion only on continuous anatomy. One-hot plates ride
    # their actual bone and never melt across an articulated seam.
    owner = bones[near[high]]
    weights = np.eye(int(bones.max()) + 1, dtype="f")[owner]
    if skin:
        o = neighbour_operator(faces, len(low))
        for _ in range([13, 26, 33, 15, 26, 17][k]):
            weights = 0.39 * weights + 0.61 * (o @ weights)
    idx = np.argsort(-weights, axis=1)[:, :4]
    w = np.take_along_axis(weights, idx, axis=1)
    w = w / w.sum(axis=1, keepdims=True)
    return (
        low,
        faces,
        colors,
        coat,
        norm[high],
        np.pad(idx, ((0, 0), (0, 4 - idx.shape[1]))),
        np.pad(w, ((0, 0), (0, 4 - w.shape[1]))),
    )


def pack_body(k, name, rig, pos, faces, color, normal, idx, w, visibility):
    """Write a rigged Blender preview and the compact render stream."""
    coat = np.zeros(len(pos), dtype="i")
    assert len(pos) < 65535 and len(faces) <= 100000, (name, len(pos), len(faces))
    y = pos[:, 1]
    y[:] = (y - y.min()) * height[k] / np.ptp(y) - (0.492 if k == 3 else 0.0)
    if k == 3:
        below = y < 0
        assert all(rig[j][0].startswith("train") for j in idx[below, 0]), (
            "Flight fins must be the lowest part in bind pose"
        )
    weights = np.rint(w * 255).astype("i")
    weights[:, 0] += 255 - weights.sum(axis=1)
    tree = BVHTree.FromPolygons(pos.tolist(), faces.tolist(), all_triangles=True)
    rays = [
        Vector((sqrt(1 - z * z) * cos(i * 2.4), sqrt(1 - z * z) * sin(i * 2.4), z))
        for i in range(24)
        for z in [(i + 0.5) / 12 - 1]
    ]
    cavity = np.empty(len(pos), int)
    for i, (p, n) in enumerate(zip(pos, normal)):
        n = Vector(n)
        start = Vector(p) + n * 0.0011
        ao = 0
        for ray in rays:
            dot = ray.dot(n)
            if dot < 0.025:
                continue
            hit = tree.ray_cast(start, ray, height[k] * 0.075)
            if hit[0] is not None:
                ao += dot * (1 - 0.63 * hit[3] / (height[k] * 0.075))
        cavity[i] = min(14, int(ao * 2.65))
    # Octahedral encoding leaves the original 22 byte stride intact. Twelve
    # bits per axis plus the finish index fit in the two former UV shorts.
    n = normal / np.maximum(1e-8, np.abs(normal).sum(axis=1, keepdims=True))
    xy = np.where((n[:, 2:] < 0), (1 - np.abs(n[:, 1::-1])) * np.where(n[:, :2] < 0, -1, 1), n[:, :2])
    octa = np.rint((xy * 0.5 + 0.5) * 4095).astype("i")
    pack = np.empty((len(pos), 22), dtype=np.uint8)
    pack[:, :6] = np.rint(pos * 7000).astype("<i2").view("u1").reshape(-1, 6)
    pack[:, 6:9] = np.clip(color, 0, 255)
    pack[:, 9] = cavity * 16 + np.rint(visibility * 15).astype(int)
    pack[:, 10:14] = np.stack((coat * 4096 + octa[:, 0], octa[:, 1]), axis=1).astype("<u2").view("u1")
    pack[:, 14:18] = idx
    pack[:, 18:22] = weights
    result = geometry(name, pos, faces, game, k)
    pigment(result.data, color * (1 - cavity[:, None] * 0.024))
    result.data.normals_split_custom_set_from_vertices(normal.tolist())
    result.data.use_auto_smooth = True
    rig_object(result, rig, idx, weights, k)
    print(name, "field", len(pos), len(faces), "blended", int((weights[:, 1] > 0).sum()), flush=True)
    return len(pos), pack.tobytes() + faces.astype("<u2").tobytes()


def rig_object(ob, rig, indices, weights, k):
    names = list(rig)
    if k == 5:
        names += [["shoulder0", 0, 0.204, 1.437, -0.046], ["shoulder1", 0, -0.202, 1.427, -0.019]]
    arm = bpy.data.armatures.new(ob.name + " skeleton")
    driver = bpy.data.objects.new(ob.name + " rig", arm)
    joints.objects.link(driver)
    driver.matrix_world = ob.matrix_world
    driver.rotation_euler.x = pi / 2
    driver.location.x = origins[k]
    bpy.context.view_layer.objects.active = driver
    bpy.ops.object.mode_set(mode="EDIT")
    bones = []
    for i, (name, parent, *at) in enumerate(names):
        joint = arm.edit_bones.new(name)
        joint.head = at
        child = next((b[2:] for b in names if b[1] == i and b[0].startswith(name[:-1])), None)
        joint.tail = child or (Vector(at) + Vector((0, 0.094, 0)))
        if parent >= 0:
            joint.parent = bones[parent]
        bones.append(joint)
    bpy.ops.object.mode_set(mode="OBJECT")
    driver.show_in_front = True
    arm.display_type = "STICK"
    for i, (name, *_) in enumerate(names):
        g = ob.vertex_groups.new(name=name)
        rows, cols = np.where((indices == i) & (weights > 0))
        a = weights[rows, cols]
        for amount in np.unique(a):
            g.add(rows[a == amount].tolist(), int(amount) / 255, "REPLACE")
    ob.modifiers.new("Articulated anatomy", "ARMATURE").object = driver


def finish(write_masters=True):
    # Independent high-resolution files keep each source small enough for
    # version control. The playable assembly has no external dependencies.
    directory = Path(__file__).resolve().parent / "Sculpts"
    directory.mkdir(exist_ok=True)
    for name in [o.name for o in game.objects] if write_masters else []:
        scene = bpy.data.scenes.new(name)
        scene.world = bpy.context.scene.world
        for ob in list(sculpts.objects):
            if ob.name.startswith(name + " •"):
                sculpts.objects.unlink(ob)
                scene.collection.objects.link(ob)
                ob.location.x = 0.0
        scene.display.shading.color_type = "VERTEX"
        bpy.data.libraries.write(str(directory / (name + ".blend")), {scene}, compress=True)
        for ob in list(scene.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.scenes.remove(scene)
    bpy.data.collections.remove(sculpts)
    if len(guides.objects) == 0:
        bpy.data.collections.remove(guides)
    for c in [joints]:
        c.hide_viewport = c.hide_render = True
    bpy.context.view_layer.objects.active = None
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.shading.color_type = "VERTEX"
                space.shading.show_cavity = True
                space.shading.cavity_type = "BOTH"
                # Look into the faces from above the deck.
                space.region_3d.view_rotation = Vector((-0.063, -1.0, -0.12)).to_track_quat("-Z", "Y")
                space.region_3d.view_distance = 12
                space.region_3d.view_location = (0, 0, 1.25)
