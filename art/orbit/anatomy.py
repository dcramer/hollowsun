"""Blender rest shapes and articulation masks for the six Kestrel species."""

import numpy as np
from scipy.spatial import cKDTree
import workshop as w


def ease(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def shape(k, p):
    x, y, z = p.T
    a = abs(x)
    if k == 0:
        # The back pair needs a wider stance, lower ankle and foot contact.
        leg = ease(z, 0.06, 0.194) * ease(y, 0.337, 0.17)
        y -= leg * ease(y, 0.218, 0.081) * 0.097
        x *= 1 + 0.137 * leg
        y -= 0.022 * ease(z, 0.10, 0.24) * ease(y, 0.208, 0.05)
        y[:] = np.maximum(y, 0.001)
    if k == 1:
        # Increase the ventral sweep of the blades and the arch of the neck.
        blade = ease(a, 0.125, 0.254) * ease(z, -0.15, -0.45) * ease(y, 1.039, 0.36)
        x *= 1 + 0.158 * blade
        y -= blade * 0.094
        z -= blade * 0.062
        y -= ease(z, -0.444, -0.982) * ease(a, 0.251, 0.109) * 0.098
    if k == 2:
        z *= 0.904
        x *= 0.9
        # Lower the belly, preserve toes and the topmost pressure chamber.
        y -= 0.127 * ease(y, 0.12, 0.54) * ease(y, 1.623, 0.873)
        # Roll the rim of the proboscis inward. The folds are cut into
        # the lip so that its silhouette stays scalloped in profile.
        height = y - 0.536
        d = np.hypot(x, height * 0.9)
        rim = ease(z, -0.797, -0.929)
        z += rim * (0.079 * ease(d, 0.115, 0.028) + 0.007 * np.sin(19 * np.arctan2(height, x)))
    if k == 3:
        # An aerofoil in section. Bend both fins back in depth from the
        # caudal joint. The two trailing ribbons curl clear of the deck in pose.
        u = np.minimum(a / 2, 1)
        stream = ease(y, 1.165, 0.037)
        broad = ease(y, 0.95, 1.19) * ease(a, 0.096, 0.36)
        z *= 1.0 + 1.02 * ease(a, 0.35, 0.084) * ease(y, 1.0, 1.47)
        z += stream * 1.34 + 0.56 * u * u * broad
        z += 0.099 * np.sin(7.4 * u) * broad
        z -= 0.163 * ease(a, 0.323, 0.082) * ease(y, 1.19, 1.665)
        y += broad * (0.029 + 0.061 * np.sin(u * 9.4) + 0.256 * u**4)
        y -= ease(a, 0.437, 0.077) * ease(y, 1.24, 1.74) * 0.254
        x *= 0.755
    if k == 4:
        x *= 0.921
        z *= 0.949
        z -= 0.375 * ease(z, -1.23, -1.95) * ease(y, 1.92, 0.97) * ease(a, 0.78, 0.48)
    if k == 5:
        # Deepen the air pack, rake the visor, and give the human a
        # neutral forward lean with bent knees at the animation pivots.
        pack = ease(y, 1.035, 1.224) * ease(y, 1.702, 1.537) * ease(z, 0.102, 0.213)
        z += 0.109 * pack
        z -= 0.055 * ease(y, 1.38, 1.778)
        z -= 0.068 * ease(y, 0.093, 0.618) * ease(y, 0.998, 0.664)
        x *= 1 + 0.082 * ease(y, 1.131, 1.511) * ease(y, 1.7, 1.52)
    y[:] = (y - y.min()) * w.height[k] / np.ptp(y) - (0.492 if k == 3 else 0)


def complete_color(k, v, views):
    # Select the best exposed projection at each vertex. The side plate is
    # also a source for the far side of the pressure suit. Only use a
    # reflected point if the same patch really exists on the opposite side.
    score = views[:, :, 2]
    plate = views[score.argmax(0), np.arange(len(v))]
    if k == 3:
        # A two-sided translucent fin shares veins through its thickness.
        missing = (plate[:, 2] < 0.5) & ((abs(v[:, 0]) > 0.124) | (v[:, 1] < 1.1))
        lit = plate[:, 2] > 0.53
        dist, near = cKDTree(v[lit, :2]).query(v[missing, :2], workers=5)
        back = plate[lit][near]
        back[:, 2] *= ease(dist, 0.068, 0.016) * 0.87
        plate[missing] = back
    else:
        dist, near = cKDTree(v).query(v * [-1, 1, 1], workers=5)
        reflected = plate[near]
        gain = ease(dist, 0.057 * w.height[k], 0.009 * w.height[k]) * 0.89
        take = reflected[:, 2] * gain > plate[:, 2] + 0.12
        plate[take] = reflected[take]
        plate[take, 2] *= gain[take]
    return plate


def inpaint(k, v, f, projection):
    # Diffuse neighboring pigment along the surface into occluded recesses.
    # Do not project the chest through the back onto the pack.
    rgb = projection[:, 3:].copy()
    conf = ease(projection[:, 2], 0.08, 0.57)
    seen = conf > 0.49
    tree = cKDTree(v[seen])
    near = tree.query(v[~seen], workers=5)[1]
    rgb[~seen] = rgb[seen][near]
    op = w.neighbour_operator(f, len(v))
    fac = (0.88 * (1 - conf))[:, None]
    for i in range(24):
        rgb += fac * (op @ rgb - rgb)
    return rgb


def bind(k, rig, p, f):
    ids = {name: j for j, (name, *_) in enumerate(rig)}
    if k == 5:
        ids.update(shoulder0=len(ids), shoulder1=len(ids) + 1)
    # The initial regions describe the moving anchors. Diffuse them over
    # actual topology, so an overlapping claw cannot pull on the thorax.
    x, y, z = p.T
    a = abs(x)
    labels = np.zeros(len(p), int)

    def put(name, mask):
        labels[mask] = ids[name]

    if k == 0:
        put("head", (z < 0.088) & (y > 0.268))
        put("jaw", (z < -0.23) & (a < 0.11) & (y < 0.358))
        for i in range(3):
            put("tail" + str(i), (z > 0.071 + i * 0.044) & (a < 0.145) & (y > 0.307))
    if k == 1:
        put("head", (z < -0.276) & (a < 0.315))
        put("jaw", (z < -0.558) & (a < 0.14) & (y < 1.017))
    if k == 2:
        put("head", (z < -0.26) & (a < 0.404) & (y > 0.284) & (y < 0.986))
        put("tail0", y > 0.984)
        put("tail1", (y > 1.079) & (z > 0.137))
        put("tail2", (y > 1.148) & (z > 0.23))
    if k == 3:
        put("head", (y > 0.652) & (a < 0.142) & (z < -0.096))
    if k == 4:
        put("head", (z < -0.671) & (a < 0.72) & (y > 1.254))
        put("jaw", (z < -1.171) & (a < 0.663) & (y < 1.74))
    if k == 5:
        put("head", y > 1.655)
    for s, l in [(1, "l"), (-1, "r")]:
        side = x * s > 0
        if k == 0:
            put("claw" + l + "0", side & (z < -0.219) & (a > 0.019) & (a < 0.115) & (y < 0.324))
            put("claw" + l + "1", side & (z < -0.321) & (a < 0.106) & (y < 0.258))
            put("jaw", side & (a < 0.13) & (z < -0.239) & (z > -0.304) & (y < 0.371))
            mask = (a > 0.13) & (y < 0.293 + 0.556 * a)
            front = z < 0.068
        if k == 1:
            mask = (
                ((a > 0.218) & (y < 1.398))
                | ((y < 0.878) & (z > -0.26))
                | ((a > 0.162) & (z > 0.14) & (y < 1.235))
            )
            front = z < 0.268
        if k == 2:
            mask = (y < 0.249) | ((a > 0.284) & (y < 0.298 + 0.889 * a))
            front = z < 0.191
        if k == 3:
            put("wing" + l, side & (a > 0.091))
            put("train" + l, side & (y < 0.481))
            continue
        if k == 4:
            mask = (y < 0.831) | ((a > 0.637) & (y < 1.158 + 1.03 * a)) | ((y < 1.687) & (z > 0.766))
            front = z < 0.534
        if k == 5:
            mask = (y < 0.854) | ((y < 0.935) & (a > 0.114))
            front = np.ones(len(p), bool)
            put(
                "shoulder" + str(int(s < 0)),
                side & (a > 0.207 + 0.065 * ease(y, 1.476, 1.125)) & (y > 1.078) & (y < 1.661),
            )
        for row, where in [("front", front), ("rear", ~front)]:
            name = row + l
            if name + "0" not in ids:
                continue
            local = side & mask & where
            put(name + "0", local)
            for i in (1, 2):
                bone = name + str(i)
                pivot = rig[ids[bone]][3]
                put(bone, local & (y < pivot))
    op = w.neighbour_operator(f, len(p))
    weights = np.eye(len(ids), dtype="f")[labels]
    for _ in range([16, 26, 29, 17, 23, 19][k]):
        weights += 0.63 * (op @ weights - weights)
    ix = np.argsort(-weights, axis=1)[:, :4]
    wgt = np.take_along_axis(weights, ix, axis=1)
    wgt /= wgt.sum(axis=1, keepdims=True)
    return ix, wgt
