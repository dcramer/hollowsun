"""Prepare editable, registered sculpt masters. Re-export from those saved
masters by default. ORBIT_SCAN points at an optional folder of registered
reference meshes for building a fresh set of masters."""

import sys, os, json, base64
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parent
if not bpy.app.background:
    raise RuntimeError("Use a fresh background Blender process")
sys.path.insert(0, str(ROOT))
bpy.ops.wm.read_factory_settings(use_empty=True)
import workshop as w
import anatomy
from references import names, root, dorsal
from workshop import np


def create(k, name, directory):
    source = np.load(Path(directory) / (name + ".npz"))
    q, f = source["v"], source["f"]
    views = source["views"]
    tex = anatomy.complete_color(k, q, views[:1] if name in dorsal else views)
    pigment = tex.copy()
    if name in dorsal:
        back = views[1]
        take = back[:, 2] > tex[:, 2] + 0.04
        pigment[take] = back[take]
    anatomy.shape(k, q)
    ob = w.geometry(name + " • sculpt", q, f, w.sculpts, k)
    data = ob.data.attributes.new("Projection", "FLOAT_VECTOR", "POINT")
    data.data.foreach_set("vector", tex[:, :3].copy().ravel())
    if name in dorsal:
        data = ob.data.attributes.new("Dorsal", "FLOAT_VECTOR", "POINT")
        data.data.foreach_set("vector", back[:, :3].copy().ravel())
    if k == 0:
        # Remove the extra middle limb and close the sagittal cut.
        mirror = ob.modifiers.new("Bilateral carapace", "MIRROR")
        mirror.use_bisect_axis[0] = True
        mirror.use_bisect_flip_axis[0] = True
        mirror.merge_threshold = 0.0011
        w.apply(ob, mirror)
    # Smooth the sampling grid and hold the sharp crests with a reverse
    # Laplacian step. Small surface folds are sculpted along the normals.
    me = ob.data
    v = w.transfer(me)
    f = w.triangles(me)
    op = w.neighbour_operator(f, len(v))
    for _ in range(3):
        v += 0.61 * (op @ v - v)
        v -= 0.47 * (op @ v - v)
    if k == 0:
        from scipy.spatial import cKDTree

        ids = cKDTree(q).query(np.c_[-abs(v[:, 0]), v[:, 1:]], workers=5)[1]
        pigment = pigment[ids]
    color = anatomy.inpaint(k, v, f, pigment)
    tone = color.mean(axis=1) / 255
    grain = tone.copy()
    for _ in range(10):
        grain += 0.79 * (op @ grain - grain)
    # Shallow relief from the high-frequency pigment, with an independent
    # skin fold field for the large organic areas and non-projected back.
    length = w.height[k]
    relief = np.clip(tone - grain, -0.174, 0.174) * 0.006
    if k == 5:
        # Push the visor out into a smooth shield with an inset seal.
        x, y, z = v.T
        radius = np.hypot(x / 0.116, (y - 1.799) / 0.06)
        lens = anatomy.ease(radius, 1.14, 0.84) * anatomy.ease(z, -0.128, -0.172)
        z += lens * (-0.245 + 0.049 * (x / 0.116) ** 2 + 0.021 * ((y - 1.799) / 0.06) ** 2 - z)
        relief *= 1.0 - lens
    if k not in (3, 5):
        fibre = w.noise(v, [20, 26, 15] / np.float32(length), 59)
        creases = np.exp(-80 * fibre * fibre)
        relief += 0.00068 * fibre - 0.00083 * creases
        color *= 1.0 - 0.171 * creases[:, None]
    v += w.transfer(me, "normal") * (length * relief)[:, None]
    me.vertices.foreach_set("co", v.ravel())
    me.update()
    w.pigment(me, color)
    return ob


def master_normals(v, f):
    # Parallel accumulation in Blender can round a normal across the
    # 12-bit packing boundary. Sum corner angles in stable face order.
    n = np.zeros(v.shape, dtype="d")
    for start in range(0, len(f), 200000):
        tri = f[start : start + 200000]
        p = v[tri].astype("d")
        edges = w.normalize((np.roll(p, -1, axis=1) - p).reshape(-1, 3)).reshape(p.shape)
        normal = w.normalize(np.cross(edges[:, 0], edges[:, 1]))
        cosines = -(edges * np.roll(edges, 1, axis=1)).sum(2)
        weights = np.arccos(np.clip(cosines, -1.0, 1.0))
        np.add.at(n, tri.ravel(), (normal[:, None] * weights[:, :, None]).reshape(-1, 3))
    return w.normalize(n).astype("f")


def export(k, name, rig, ob):
    me = ob.data
    v = w.transfer(me)
    f = w.triangles(me)
    high_n = master_normals(v, f)
    rgb = np.empty((len(v), 4), np.float32)
    me.color_attributes["Pigment"].data.foreach_get("color_srgb", rgb.ravel())
    uv = np.empty_like(v)
    me.attributes["Projection"].data.foreach_get("vector", uv.ravel())
    # The fitted glove and forearm follow the equipment sockets in play.
    # Keep the uncut A pose in the source file for sculpting and inspection.
    if k == 5:
        from scipy.sparse.csgraph import connected_components
        from scipy.spatial import cKDTree

        x, y, z = v.T
        lower = f[(y[f] < 1.221).all(1)]
        _, components = connected_components(w.neighbour_operator(lower, len(v)), directed=False)
        wrists = cKDTree(v).query([[0.345, 1.0, 0.0], [-0.345, 1.0, 0.0]])[1]
        cut = np.isin(components, components[wrists]) & (y < 1.199)
        assert 0.014 < cut.mean() < 0.15 and abs(x[cut]).min() > 0.185, "Check the wrist cut on the master"
        f = f[~cut[f].any(axis=1)]
    # Simplification tracks collapse ancestry in local vertex order.
    use, rev = np.unique(f.ravel(), return_inverse=True)
    p, t, sel = w.reduce_patch(v[use], rev.reshape(-1, 3), [63900, 95100, 86200, 63300, 97800, 97800][k])
    sel = use[sel]
    a, b, c = np.rint(p[t] * 7000).transpose(1, 0, 2)
    t = t[np.any(np.cross(b - a, c - a), axis=1)]
    used, rev = np.unique(t.ravel(), return_inverse=True)
    p = p[used]
    t = rev.reshape(-1, 3)
    sel = sel[used]
    tex = uv[sel].copy()
    # Suppress filtering across a change of projection. Solid pigment
    # beneath the texture continues uninterrupted along the seam.
    seam = np.ptp(tex[t, :2], axis=1).max(axis=1) > 0.042
    tex[t[seam].ravel(), 2] = 0
    projection = np.clip(tex[:, :2], 0, 1)
    if name in dorsal:
        me.attributes["Dorsal"].data.foreach_get("vector", uv.ravel())
        reverse = uv[sel].copy()
        reverse[t[np.ptp(reverse[t, :2], axis=1).max(axis=1) > 0.042].ravel(), 2] = 0
        projection = np.column_stack((projection, np.clip(reverse, 0, 1)))
    if k == 5:
        # Offset the upper sleeve toward the current arm sockets. The
        # mobile shell overlaps a gently tapered end on the upper arm.
        a = abs(p[:, 0])
        sleeve = (
            anatomy.ease(a, 0.203, 0.267)
            * anatomy.ease(p[:, 1], 1.581, 1.258)
            * anatomy.ease(p[:, 1], 1.171, 1.209)
        )
        cuff = anatomy.ease(p[:, 1], 1.288, 1.204) * sleeve
        right = p[:, 0] > 0
        p[:, 0] += sleeve * np.where(right, -0.037, 0.033) - 0.65 * cuff * (
            p[:, 0] - np.sign(p[:, 0]) * 0.338
        )
        p[:, 1] += sleeve * np.where(right, 0.039, -0.029)
        p[:, 2] += sleeve * np.where(right, -0.17, -0.066) - 0.65 * cuff * (p[:, 2] - 0.028)
        rgb[sel, :3] *= (1.0 - 0.68 * cuff)[:, None]
        tex[:, 2] *= 1.0 - cuff
    normal = high_n[sel]
    indices, weights = anatomy.bind(k, rig, p, t)
    count, raw = w.pack_body(
        k, name, rig, p, t, rgb[sel, :3] * 255, normal, indices, weights, np.clip(tex[:, 2], 0, 1)
    )
    projected = np.rint(65535 * projection).astype("<u2")
    return [rig, count, base64.b64encode(raw).decode(), base64.b64encode(projected.tobytes()).decode()]


rigs = json.loads((ROOT / "bones.json").read_text())
path = root / "orbitalBodies.js"
selected = os.environ.get("ORBIT_ONLY")
bodies = json.loads(path.read_text().removeprefix("export default ")) if selected else [None] * 6
directory = os.environ.get("ORBIT_SCAN")
for k, name in enumerate(names):
    if selected and str(k) not in selected:
        continue
    if directory:
        ob = create(k, name, directory)
    else:
        with bpy.data.libraries.load(str(ROOT / "Sculpts" / (name + ".blend"))) as (src, dst):
            dst.objects = [name + " • sculpt"]
        ob = dst.objects[0]
        w.sculpts.objects.link(ob)
        ob.location.x = w.origins[k]
    print(name, "master", len(ob.data.polygons), flush=True)
    bodies[k] = export(k, name, rigs[k], ob)
    if not directory:
        # Library objects retain a fake user. Do not duplicate the complete
        # high-resolution library inside the small playable lineup.
        large = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(large, do_unlink=True)
if not selected:
    w.finish(bool(directory))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Lineup.blend"), compress=True)
path.write_text("export default " + json.dumps(bodies, separators=(",", ":")) + "\n")
