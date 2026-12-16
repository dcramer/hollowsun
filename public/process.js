import { fit } from './interiors.js'
import * as T from '/three/build/three.module.min.js'
import { Parts } from './models.js'

const tar = 0x131e2a,
  blue = 0x284865,
  steel = 0x57758b,
  white = 0xadc3c7,
  ice = 0x68eeff,
  safety = 0xd55519
export function conduit(b, c, path, r) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  const shell = new T.TubeGeometry(curve, 22, r, 10, false)
  b.add(shell, c, 0, 0, 0, 1, 1, 1)
  shell.dispose()
}

// At the centre of the heat exchanger the impellers counter-rotate on
// separate shafts. Keep the lowest edge of the intake above the play space.
export function exchanger(light) {
  const chassis = new Parts(),
    impeller = new Parts()
  const ring = (r, z, w, c, lit = false) => {
    const profile = new T.TorusGeometry(r, w, 9, 72)
    chassis.add(profile, c, 0, 0, z, 1, 1, 1, 0, 0, 0, lit)
    profile.dispose()
  }
  for (const [r, z, w, c] of [
    [3.13, 0, 0.511, blue],
    [3.324, -0.52, 0.233, tar],
    [3.392, 0.54, 0.218, steel],
    [3.13, 0.512, 0.187, white],
    [2.763, 0.574, 0.153, tar],
    [2.662, 0.56, 0.068, ice],
    [2.573, 0.284, 0.067, ice],
    [2.49, -0.107, 0.056, ice],
    [2.44, -0.648, 0.11, blue],
    [0.631, 0.631, 0.035, ice],
  ])
    ring(r, z, w, c, c === ice)
  for (const dir of [-1, 1]) {
    chassis.box(blue, dir * 2.682, 2.388, -0.143, 0.91, 5.08, 1.46, 0, 0, dir * 0.122)
    chassis.box(steel, dir * 2.733, 2.388, 0.153, 0.726, 5.08, 1.22, 0, 0, dir * 0.122)
    for (let i = 0; i < 4; i++) {
      const z = i * 0.41 - 0.78
      conduit(
        chassis,
        [steel, white, blue, safety][i],
        [
          [dir * 2.99, 0.46, z],
          [dir * 4.12, 0.375, z],
          [dir * 5.08, 1.39, z],
          [dir * 5.25, 5.18, z],
        ],
        0.183,
      )
      conduit(
        chassis,
        [blue, steel, tar, white][i],
        [
          [dir * 2.638, -1.37, z],
          [dir * 4.385, -1.67, z],
          [dir * 5.884, -0.48, z],
          [dir * 6.13, 5.186, z],
        ],
        0.19,
      )
    }
    for (let i = 0; i < 6; i++) {
      chassis.box(tar, dir * 5.651, 1.62 + i * 0.541, 0, 1.473, 0.137, 2.082)
      chassis.box(steel, dir * 5.651, 1.68 + i * 0.541, 0, 1.625, 0.082, 2.143)
    }
  }
  for (let i = 0; i < 48; i++) {
    const a = (Math.PI * i) / 24,
      s = Math.sin(a),
      c = Math.cos(a)
    const rim = (r, z, w, h, d, color, lit = false) =>
      chassis.box(color, r * s, r * c, z, w, h, d, 0, 0, -a, lit)
    rim(3.414, 0.11, 0.315, 0.52, 1.322, i % 4 === 0 ? white : steel)
    rim(3.409, 0.784, 0.204, 0.371, 0.094, i % 4 === 0 ? safety : tar)
    rim(2.952, 0.683, 0.136, 0.358, 0.123, i % 3 === 0 ? steel : tar)
    if (i % 4 === 0) rim(3.432, 0.845, 0.116, 0.213, 0.027, ice, true)
    if (i % 6 === 0) {
      rim(1.719, 0.674, 0.128, 2.172, 0.165, tar)
      rim(1.719, 0.782, 0.061, 2.134, 0.066, steel)
    }
    if (i % 2) continue
    // Cambered impeller vanes cast a changing silhouette against the core.
    const blade = new T.PlaneGeometry(0.49, 2.01, 3, 8)
    const p = blade.attributes.position
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j),
        y = p.getY(j),
        r = y + 1.505
      const t = a - 0.124 * r * r + x * 0.43
      p.setXYZ(j, r * Math.sin(t), r * Math.cos(t), x + 0.149 * Math.sin(r * 1.35))
    }
    impeller.add(blade, i % 8 ? steel : white, 0, 0, 0, 1, 1, 1)
    blade.dispose()
  }
  for (const [r, z, h, c] of [
    [2.534, -0.633, 0.091, 0x246693],
    [0.829, 0.148, 0.913, tar],
    [0.68, 0.549, 0.416, steel],
    [0.484, 0.759, 0.154, blue],
    [0.234, 0.861, 0.123, ice],
  ]) {
    chassis.tube(c, 0, 0, z, r, r, h, 48, 0, c === ice || r > 2, Math.PI / 2)
  }
  const unit = light.dress(chassis.group())
  const fan = light.dress(impeller.group())
  // Heat recovery cells straddle the pump, suspended from the incoming lines.
  const rack = new Parts()
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = (4.205 + i * 1.436) * s
      fit(unit, light, 'vessel', x, -0.611, 1.742, 1, 1.326, 0, 1)
      conduit(
        rack,
        i ? white : steel,
        [
          [x, 1.341, 1.742],
          [x, 1.797, 1.742],
          [x, 2.189, 1.287],
          [x, 2.318, 0.497],
        ],
        0.134,
      )
      conduit(
        rack,
        i ? steel : safety,
        [
          [x, -2.445, 1.742],
          [x, -2.899, 1.742],
          [x, -3.232, 1.209],
          [x, -3.236, -0.035],
          [s * 4.45, -1.702, -0.269],
        ],
        0.103,
      )
    }
    for (const y of [-2.1, 0.842]) {
      rack.box(tar, s * 4.923, y, 1.083, 3.102, 0.313, 1.57)
      for (let j = 0; j < 3; j++) rack.box(steel, s * (3.47 + j * 1.453), y, 1.97, 0.122, 0.542, 0.158)
    }
    rack.box(steel, s * 4.905, 2.46, 1.296, 3.411, 0.463, 1.542)
    rack.box(ice, s * 4.905, 2.218, 1.922, 3.031, 0.038, 0.247, 0, 0, 0, true)
    for (let i = 0; i < 3; i++) rack.tube(blue, s * (3.61 + 1.313 * i), 3.91, 1.357, 0.139, 0.139, 2.843, 12)
  }
  unit.add(light.dress(rack.group()))
  fan.name = 'impeller'
  unit.add(fan)
  return unit
}

// Curved fronds use a raised midrib and tapered, rolled edges. Geometry
// is shared between the six tanks. Stems and roots stay above head height.
export function canopy(b, rand) {
  const leaf = new T.PlaneGeometry(1, 1, 4, 10)
  const p = leaf.attributes.position
  for (let j = 0; j < p.count; j++) {
    const t = p.getY(j) + 0.5,
      w = 2 * p.getX(j)
    const width = Math.pow(Math.sin(Math.PI * t), 0.71) * (0.82 + 0.18 * Math.cos(t * 31))
    p.setXYZ(
      j,
      w * width,
      t,
      0.32 * Math.sin(3.6 * t) - 0.11 * Math.abs(w) * width + 0.061 * w * Math.sin(6 * t),
    )
  }
  // Back faces have their own lighting so the grow lamps pick up the canopy underside.
  const front = [...leaf.index.array]
  leaf.setIndex(front.concat([...front].reverse()))
  for (let j = 0; j < 14; j++) {
    const a = 2.4 * j,
      x = Math.sin(a),
      z = Math.cos(a)
    const length = 1.27 + rand() * 1.01
    const at = (t) => [
      x * (1.13 + 0.57 * t) + z * 0.216 * Math.sin(t * 6),
      5.286 - t * length,
      z * (1.13 + 0.57 * t) - x * 0.246 * Math.sin(t * 6),
    ]
    conduit(b, 0x42662a, [0, 0.26, 0.47, 0.76, 1].map(at), 0.029)
    for (let k = 0; k < 10; k++) {
      const t = k / 10,
        d = k % 2 ? 1 : -1
      const [u, y, v] = at(t)
      const h = (1 - t * 0.61) * (0.62 + rand() * 0.526)
      const mat = [0x94b831, 0x41884f, 0x629839, 0x237153][(j + k) % 4]
      const rot = new T.Euler(0.981 + t * 0.916, a + d * 0.871, d * 0.58, 'YXZ').reorder('XYZ')
      b.add(leaf, mat, u, y, v, 0.18 * h, h, 0.714 * h, rot.x, rot.y, rot.z)
    }
    if (j % 3 === 1) {
      const [u, y, v] = at(0.641)
      for (let k = 0; k < 6; k++) {
        const t = k * 1.047 + a
        b.add(leaf, k % 2 ? 0xff952c : 0xe54721, u, y, v, 0.061, 0.347, 0.43, 1.04, t, 0.23, k % 2 === 0)
      }
    }
  }
  leaf.dispose()
}
