"""Register the source views to the closed surfaces in 3D, in metres.
Run in the same folder as the recovered .ply files. The images are sampled
as read-only material data. All modeling, skinning and export run in Blender.
"""

from pathlib import Path
import sys
import numpy as np
import trimesh
from scipy.ndimage import binary_dilation, maximum_filter, distance_transform_edt
from scipy.sparse.csgraph import connected_components
from scipy.optimize import minimize
from references import names, cells, dorsal, root


def orient(k, m):
    v = m.vertices
    v -= m.bounds.mean(0)
    # The longer creatures came back looking down the negative X axis.
    if k in (1, 4):
        v[:] = v[:, [2, 1, 0]] * [-1, 1, 1]
    else:
        v[:] *= [-1, 1, -1]
    v[:, 1] -= v[:, 1].min()
    v *= [0.66, 1.6, 1.63, 1.96, 3.54, 1.94][k] / np.ptp(v[:, 1])


def axes(yaw, pitch):
    a, b = np.radians([yaw, pitch])
    c, s = np.cos(a), np.sin(a)
    t, u = np.cos(b), np.sin(b)
    return np.array([[-c, 0, s], [-s * u, -t, -c * u], [-s * t, u, -c * t]])


def register(k, m, idx, cell, yaw, pitch):
    from PIL import Image

    file = "dorsal" if idx and names[k] in dorsal else cells[names[k]][0]
    plate = np.asarray(Image.open(root / (file + ".png")))
    x, y, r, b = cell
    crop = plate[y:b, x:r]
    mask = crop[:, :, 3] > 105
    if idx and k == 1:
        mask[-27:, 257:372] = False
    if idx and k == 4:
        mask[:27, :243] = mask[:27, -232:] = False
    rows, cols = np.where(mask)
    start = np.array([cols.min(), rows.min()])
    size = np.array([np.ptp(cols), np.ptp(rows)])

    def project(v):
        return (v - v.min(0)) * size / np.ptp(v, axis=0) + start

    probe = np.asarray(m.vertices)[:: max(len(m.vertices) // 90000, 1)]
    small = mask[::5, ::5]

    def score(par):
        pix = project(probe @ axes(*par)[:2].T)
        im = np.zeros((small.shape[0] + 1, small.shape[1] + 1), bool)
        im[tuple(np.rint(pix * 0.2).astype(int).T[::-1])] = 1
        im = binary_dilation(im)[:-1, :-1]
        return 1 - (im & small).sum() / (im | small).sum()

    if idx == 0 and k not in [3, 5]:
        opt = minimize(
            score,
            [yaw, pitch],
            method="Powell",
            bounds=[(max(yaw - 23, 0), min(yaw + 27, 90)), (-18, 27)],
            options={"xtol": 0.03, "maxiter": 4},
        )
        yaw, pitch = opt.x
    print(
        names[k],
        idx,
        "camera",
        round(yaw, 2),
        round(pitch, 2),
        "overlap",
        round(1 - score([yaw, pitch]), 3),
        flush=True,
    )
    mat = axes(yaw, pitch)
    world = m.vertices @ mat.T
    uv = project(world[:, :2])
    # Measure occlusion by projecting the complete surface before cutting
    # the shoulder sockets or adjusting the wing camber.
    ij = tuple(np.rint(uv).astype(int).T[::-1])
    depth = np.full(mask.shape, -100.0)
    np.maximum.at(depth, ij, world[:, 2])
    back = maximum_filter(depth, size=7)[ij] - world[:, 2]
    n = m.vertex_normals @ mat[2]
    facing = np.clip((n + 0.085) * 1.7, 0, 1)
    visible = np.clip(1 - back / (np.ptp(world[:, 1]) * 0.061), 0, 1) * facing
    visible *= np.clip((distance_transform_edt(mask)[ij] - 0.5) / 4.0, 0, 1)
    rgb = crop[ij][:, :3]
    uv = (uv + np.array([x + 0.5, y + 0.5])) / [plate.shape[1], plate.shape[0]]
    return np.c_[uv, visible, rgb].astype("f")


def stage(name):
    k = names.index(name)
    m = trimesh.load(name + ".ply", process=False)
    _, idx = connected_components(m.edges_sparse, directed=False)
    sizes = np.bincount(idx)
    m.update_faces((sizes[idx[m.faces[:, 0]]] > max(750, 0.003 * len(idx))) & m.nondegenerate_faces())
    m.remove_unreferenced_vertices()
    if m.volume < 0:
        m.invert()
    orient(k, m)
    data = register(k, m, 0, cells[name][1], [15, 62, 41, 0, 46, 0][k], [7, 0, 0, 0, 0, 0][k])
    views = [data]
    if k == 5:
        views += [
            register(k, m, 1, (1024, 0, 1536, 1024), 180, 0),
            register(k, m, 2, (520, 0, 1024, 1024), 90, 0),
        ]
    elif name in dorsal:
        views.append(register(k, m, 1, dorsal[name], 180, [15, 8, 15, 0, 12][k]))
    np.savez(name + ".npz", v=m.vertices.astype("f"), f=m.faces.astype("i"), views=np.stack(views))


if __name__ == "__main__":
    for name in sys.argv[1:] or names:
        stage(name)
