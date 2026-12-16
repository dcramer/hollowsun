import { fit } from './interiors.js'
// Repeated pressings use one set of triangles per assembly. Mill the
// corners in profile and bevel the outer lip, so a moving lamp catches it.
import * as T from '/three/build/three.module.min.js'

const black = 0x0f1921,
  rubber = 0x10151b,
  steel = 0x41515c,
  nickel = 0x788996,
  ceramic = 0x9facae,
  warn = 0xe39530
function plate(b, color, x, y, z, w, h, d, c = 0.08, ry = 0) {
  const r = Math.min(c, w * 0.31, h * 0.35)
  const path = new T.Shape()
  const a = w / 2 - r,
    u = h / 2 - r
  path.moveTo(-a, -h / 2)
  path.lineTo(a, -h / 2)
  path.lineTo(w / 2, -u)
  path.lineTo(w / 2, u)
  path.lineTo(a, h / 2)
  path.lineTo(-a, h / 2)
  path.lineTo(-w / 2, u)
  path.lineTo(-w / 2, -u)
  path.closePath()
  const bevel = Math.min(0.024, d * 0.26, w * 0.04, h * 0.04)
  const geo = new T.ExtrudeGeometry(path, {
    depth: d,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  })
  b.add(geo, color, x - (Math.sin(ry) * d) / 2, y, z - (Math.cos(ry) * d) / 2, 1, 1, 1, 0, ry)
  geo.dispose()
}

// A single print atlas for the station. Ink is shaded by the same lights
// as its substrate. No emissive text on unpowered maintenance bays.
export function transfers() {
  const map = document.createElement('canvas')
  map.width = 2048
  map.height = 2048
  const c = map.getContext('2d')
  const fill = (t, x, y, w, h) => {
    c.fillStyle = t
    c.fillRect(x, y, w, h)
  }
  const letters = (s, x, y, size, color, max) => {
    c.fillStyle = color
    c.font = '900 ' + size + 'px Cond, sans-serif'
    c.fillText(s, x, y, max)
  }
  const ivory = '#dee1d4',
    safety = '#ed992b',
    dark = '#0b1118'
  const names = [
    'COOLANT',
    'FUSION',
    'BIOSPHERE',
    'FREIGHT',
    'LAUNCH',
    'DOCK A',
    'UPLINK',
    'DOCK B',
    'MED LAB',
    'TRANSIT',
  ]
  for (let i = 0; i < 16; i++) {
    c.save()
    c.translate((i % 2) * 1024, (i >> 1) * 256)
    c.beginPath()
    c.rect(0, 0, 1024, 256)
    c.clip()
    if (i < 10) {
      const key = i < 5 ? 'ABCDE'[i] : '0' + (i + 1)
      letters(key, 10, 227, 278, ivory, 277)
      fill(ivory, 302, 31, 5, 194)
      letters('KESTREL   /   SECTOR   ' + key, 341, 63, 40, ivory, 480)
      letters(names[i], 339, 182, 126, ivory, 590)
      fill(ivory, 343, 209, 566, 13)
      c.globalCompositeOperation = 'destination-out'
      fill('#000', 0, 118, 282, 6)
    } else if (i === 10) {
      fill(safety, 0, 0, 1024, 256)
      c.transform(1, 0, -0.72, 1, 0, 0)
      for (let j = 0; j < 8; j++) fill(dark, j * 196, 0, 96, 256)
    } else if (i === 11) {
      fill(dark, 3, 3, 1018, 250)
      fill(safety, 22, 20, 980, 77)
      letters('!     H I G H    V O L T A G E', 49, 81, 68, dark, 935)
      letters('ISOLATE BEFORE SERVICE', 39, 171, 72, ivory, 936)
      letters('DANGER    /    440V       +      POWER FEED 09          > > >', 45, 225, 39, ivory, 904)
    } else if (i === 12) {
      letters('K / 07', 0, 203, 218, ivory, 440)
      fill(safety, 468, 32, 18, 170)
      for (let j = 0; j < 85; j++) fill(ivory, 517 + j * 5.53, 36 + (j % 4) * 4, 1 + ((j * j) % 5) * 0.88, 87)
      letters('KH   1178 A    |    03.19.88', 517, 198, 49, ivory, 476)
    } else if (i === 13) {
      fill(safety, 4, 12, 11, 224)
      letters('CAUTION', 41, 108, 106, safety, 436)
      letters('CLEAR ZONE', 42, 210, 91, ivory, 433)
      for (let j = 0; j < 3; j++) {
        c.beginPath()
        c.moveTo(525 + 161 * j, 21)
        for (const [x, y] of [
          [87, 21],
          [175, 127],
          [87, 233],
          [0, 233],
          [88, 127],
        ])
          c.lineTo(525 + 161 * j + x, y)
        c.fill()
      }
    } else if (i === 14) {
      letters('07', 5, 233, 290, ivory, 294)
      letters('KESTREL     /    SURVEY DIVISION', 347, 85, 51, ivory, 640)
      fill(ivory, 346, 112, 643, 7)
      letters('PRESSURE SEAL       250 KPA', 347, 185, 55, ivory, 640)
    } else {
      letters('M  /  17', 15, 199, 201, ivory, 590)
      fill(safety, 636, 40, 7, 161)
      letters('E V A', 672, 113, 82, ivory, 314)
      letters('K-99  S/N 9067', 672, 188, 44, ivory, 304)
    }
    c.restore()
  }
  const ink = new T.CanvasTexture(map)
  ink.colorSpace = T.SRGBColorSpace
  ink.anisotropy = 8
  return ink
}
// The offline Blender rig exporter only needs geometry.
export const ink = typeof document === 'undefined' ? null : transfers()
export function marking(parent, light, x, y, z, w, h, index, ry = 0, rx = 0) {
  const geo = new T.PlaneGeometry(w, h)
  const uv = geo.attributes.uv
  for (let i = 0; i < 4; i++)
    uv.setXY(
      i,
      ((index % 2) + 0.01 + 0.98 * uv.getX(i)) / 2,
      1 - ((index >> 1) + 0.013 + 0.974 * (1 - uv.getY(i))) / 8,
    )
  const m = new T.Mesh(geo, light.ink)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, 0, 'YXZ')
  parent.add(m)
  return m
}

function loom(b, color, path, r = 0.034) {
  const curve = new T.CatmullRomCurve3(path.map((v) => new T.Vector3(...v)))
  const tube = new T.TubeGeometry(curve, path.length * 3, r, 7, false)
  b.add(tube, color, 0, 0, 0, 1, 1, 1)
  tube.dispose()
}

export function serviceBay(g, b, light, index, paint, ad, variant) {
  // Door-sized modular lockers. Keep all pipe runs clear of the vents.
  b.box(black, 0, 2.14, 0.035, 6.21, 3.83, 0.102)
  b.box(rubber, 0, 4.39, 0.077, 6.46, 1.47, 0.183)
  for (let i = 0; i < 3; i++) {
    const y = 3.93 + 0.299 * i
    b.tube([steel, paint, black][i], 0, y, 0.202, 0.117, 0.117, 6.36, 12, 0, false, 0, Math.PI / 2)
    for (const x of [-2.59, -0.65, 1.83])
      b.tube(nickel, x, y, 0.202, 0.135, 0.135, 0.084, 12, 0, false, 0, Math.PI / 2)
  }
  for (const x of [-2.35, 1.64]) b.box(steel, x, 4.22, 0.369, 0.131, 1.13, 0.145)
  for (let i = 0; i < 4; i++) {
    loom(
      b,
      i === 2 ? 0x673728 : rubber,
      [
        [-3.16, 5.67, 0.34],
        [-2.22, 5.07, 0.351],
        [-0.74, 4.98 - 0.067 * i, 0.412],
        [1.62, 5.36 - 0.121 * i, 0.41],
        [2.81, 5.972, 0.314],
      ],
      0.037 + 0.005 * i,
    )
  }
  for (const side of [-1, 1]) {
    const x = side * 2.705
    plate(b, steel, x, 2.06, 0.14, 0.532, 3.27, 0.192, 0.12)
    plate(b, black, x, 2.21, 0.246, 0.335, 2.139, 0.039, 0.08)
    for (let j = 0; j < 11; j++) b.box(nickel, x, 2.13 + j * 0.094, 0.282, 0.304, 0.033, 0.05, 0.17)
    b.box(paint, x, 1.074, 0.258, 0.538, 0.343, 0.053)
    plate(b, black, x, 0.749, 0.218, 0.59, 0.55, 0.315, 0.1)
  }
  if (ad) return
  // Pair a labelled bay with district-specific maintenance equipment.
  const panel = variant % 2 ? 1 : -1
  const equipment = [
    ['intake', 'manifold', 'manifold', 'relay'],
    ['relay', 'intake', 'manifold', 'access'],
    ['manifold', 'access', 'intake', 'manifold'],
    ['freight', 'relay', 'access', 'freight'],
    ['relay', 'intake', 'access', 'manifold'],
    ['access', 'freight', 'intake', 'relay'],
    ['relay', 'access', 'relay', 'intake'],
    ['manifold', 'access', 'relay', 'intake'],
    ['access', 'intake', 'access', 'manifold'],
    ['manifold', 'relay', 'intake', 'access'],
  ][index][variant]
  for (const side of [-1, 1]) {
    const x = side * 1.157
    plate(b, steel, x, 0.76, 0.149, 2.212, 0.342, 0.191)
    for (let i = -2; i <= 2; i++) b.box(black, x + i * 0.405, 0.746, 0.25, 0.319, 0.086, 0.021)
    if (side === panel || variant === 2) {
      const part = side === panel ? equipment : 'access'
      if (part === 'manifold') fit(g, light, part, x, 2.184, 0.139, 1.105, 1.007)
      else {
        fit(g, light, part, x, 2.062, 0.094, 1.325, 1.343)
        plate(b, steel, x, 3.325, 0.172, 2.114, 0.285, 0.147)
        b.box(paint, x - 0.136, 3.32, 0.256, 1.731, 0.085, 0.023)
        b.box(rubber, x + 0.892, 3.321, 0.263, 0.233, 0.117, 0.04)
      }
    } else {
      plate(b, variant === 1 ? 0x627283 : ceramic, x, 2.165, 0.115, 2.219, 2.505, 0.123, 0.212)
      b.box(black, x, 1.11, 0.192, 1.909, 0.051, 0.024)
      b.box(paint, x, 2.875, 0.192, 2.217, 0.102, 0.027)
      for (const s of [-1, 1]) {
        b.box(rubber, x + s * 0.953, 1.676, 0.196, 0.062, 0.719, 0.042)
        for (const y of [1.274, 2.68, 3.194])
          b.tube(black, x + s * 0.898, y, 0.201, 0.038, 0.038, 0.049, 8, 0, false, Math.PI / 2)
      }
      plate(b, 0x25313d, x, 2.213, 0.199, 1.72, 0.964, 0.063)
      marking(g, light, x, 2.202, 0.253, 1.552, 0.421, index)
      for (let j = 0; j < 5; j++) b.box(black, x + 0.563, 1.314 + j * 0.052, 0.196, 0.419, 0.029, 0.024)
    }
  }
  for (let i = 0; i < 2; i++) {
    const a = 0.046 * i
    loom(
      b,
      i ? 0x1e2935 : rubber,
      [
        [panel * 2.49, 3.9, 0.351],
        [panel * 2.18, 3.52, 0.325],
        [panel * 2.08, 1.42, 0.336 + a],
        [panel * 1.641, 0.82, 0.349],
        [panel * 0.876, 0.636, 0.358 + a],
      ],
      0.043,
    )
  }
}

// Reinforce the mouth and the full depth of the pressure locks. Inner
// wall faces sit inside the same structural shell used for collision.
export function bulkhead(g, b, light, half, depth, paint) {
  const length = depth * 0.5
  for (const side of [-1, 1]) {
    const x = side * (half - 0.035),
      s = (-side * Math.PI) / 2
    b.box(black, x, 2.63, 0, 0.134, 5.26, depth)
    for (let i = -1; i <= 1; i++) {
      const z = i * depth * 0.324
      const body = (c, y, w, h, d, off) => b.box(c, x - side * off, y, z, d, h, w)
      body(steel, 1.261, depth * 0.306, 1.846, 0.06, 0.075)
      body(i === 0 ? 0x6a777c : 0x485765, 2.844, depth * 0.299, 1.233, 0.076, 0.083)
      body(0xd3802c, 1.905, depth * 0.308, 0.174, 0.075, 0.104)
      const part = i === 0 ? (side > 0 ? 'intake' : 'relay') : i * side > 0 ? 'access' : 'manifold'
      if (part === 'manifold') fit(g, light, part, x - side * 0.13, 1.129, z, depth * 0.143, 0.543, s, 0.58)
      else fit(g, light, part, x - side * 0.11, 1.129, z, depth * 0.169, 0.809, s, 0.79)
      if (i) {
        for (let j = 0; j < 6; j++) body(black, 2.565 + j * 0.091, depth * 0.156, 0.043, 0.045, 0.127)
        body(paint, 3.286, depth * 0.243, 0.041, 0.028, 0.131)
      }
      for (let k = 0; k < 2; k++) body(nickel, 1.991 + 0.136 * k, depth * 0.301, 0.026, 0.086, 0.109)
      for (const q of [-1, 1]) b.box(black, x - side * 0.127, 2.7, z + q * depth * 0.104, 0.09, 0.651, 0.054)
    }
    for (const k of [-1, 1]) {
      const z = depth * 0.162 * k
      b.box(black, x - side * 0.084, 2.4, z, 0.212, 4.788, 0.144)
      b.box(nickel, x - side * 0.2, 2.97, z, 0.077, 1.685, 0.052)
      fit(g, light, 'bracket', x - side * 0.115, 3.908, z, 0.572, 0.785, s, 0.694)
      const lx = x - side * 0.326
      b.box(steel, lx, 4.533, z, 0.281, 1.64, 0.341, 0, 0, -side * 0.83)
      b.box(rubber, lx - side * 0.06, 4.533, z + 0.014, 0.251, 1.358, 0.353, 0, 0, -side * 0.83)
      b.box(0x92d7fa, lx - side * 0.16, 4.46, z, 0.082, 0.94, 0.062, 0, 0, -side * 0.83, true)
    }
    for (let j = 0; j < 4; j++) {
      const y = 3.49 + j * 0.15
      b.tube(j === 2 ? paint : rubber, x - side * 0.154, y, 0, 0.069, 0.069, depth, 10, 0, false, Math.PI / 2)
    }
    for (let j = 0; j < 3; j++) {
      const u = x - side * (0.31 + j * 0.145)
      b.tube([steel, paint, black][j], u, 4.812, 0, 0.061, 0.061, depth, 12, 0, false, Math.PI / 2)
      for (const z of [-1.91, 0, 1.91])
        b.tube(nickel, u, 4.812, z, 0.077, 0.077, 0.071, 12, 0, false, Math.PI / 2)
    }
    for (const z of [-length - 0.3, length + 0.3]) {
      const dir = Math.sign(z),
        off = x + side * 0.263
      b.box(rubber, off, 2.569, z, 0.534, 5.128, 0.972)
      plate(b, steel, off, 2.617, z + dir * 0.45, 0.446, 4.974, 0.232, 0.16)
      plate(b, paint, off, 1.924, z + dir * 0.607, 0.461, 1.078, 0.106)
      for (let i = 0; i < 7; i++) b.box(black, off, 0.502 + i * 0.098, z + dir * 0.63, 0.436, 0.057, 0.071)
      b.box(nickel, off + side * 0.149, 3.224, z + dir * 0.591, 0.079, 1.251, 0.053)
      b.box(black, off, 2.671, z + dir * 0.613, 0.246, 0.261, 0.113)
      b.box(0xb5efff, off, 2.68, z + dir * 0.676, 0.152, 0.039, 0.013, 0, 0, 0, true)
      if (side * dir < 0) {
        plate(b, rubber, off, 1.602, z + dir * 0.66, 0.387, 0.67, 0.089)
        b.box(0x3b505c, off, 1.718, z + dir * 0.714, 0.309, 0.263, 0.026)
        b.box(0x7fdabc, off, 1.772, z + dir * 0.734, 0.234, 0.037, 0.023, 0, 0, 0, true)
        for (let j = 0; j < 3; j++)
          for (let k = -1; k <= 1; k++)
            b.box(nickel, off + 0.086 * k, 1.411 + j * 0.06, z + dir * 0.717, 0.062, 0.044, 0.041)
      }
    }
    marking(g, light, x - side * 0.131, 2.817, 0, 1.174, 0.29, 12, s)
    b.box(black, side * (half - 0.394), 0.015, 0, 0.415, 0.032, depth + 0.88)
    b.box(0x657581, side * (half - 0.686), 0.009, 0, 0.083, 0.022, depth + 1.21)
    for (let k = 0; k < 14; k++)
      b.box(steel, side * (half - 0.393), 0.024, ((k - 6.5) * depth) / 14, 0.32, 0.031, 0.196)
    b.box(0x8da9be, side * (half - 0.262), 0.312, 0, 0.103, 0.374, depth)
    b.box(0x5abaf2, side * (half - 0.321), 0.283, 0, 0.018, 0.033, depth * 0.855, 0, 0, 0, true)
  }
  for (const side of [-1, 1]) {
    const channel = side * (length - 0.38)
    const span = half * 2 - 1.56
    b.box(rubber, 0, 0.014, channel, span, 0.031, 0.384)
    for (const dir of [-1, 1]) b.box(nickel, 0, 0.028, channel + dir * 0.196, span, 0.026, 0.034)
    const bars = Math.round(span / 0.113)
    for (let i = 0; i < bars; i++)
      b.box(steel, span * ((i + 0.5) / bars - 0.5), 0.036, channel, 0.051, 0.026, 0.369)
    marking(
      g,
      light,
      0,
      0.036,
      side * (length + 1.003),
      1.986,
      0.438,
      13,
      side > 0 ? 0 : Math.PI,
      -Math.PI / 2,
    )
    for (const x of [-1, 1])
      marking(g, light, x * (half - 0.448), 0.039, side * (length + 0.622), 0.694, 0.178, 10, 0, -Math.PI / 2)
  }
  b.box(black, 0, 5.213, 0, half * 2, 0.228, depth)
  for (let j = -1; j <= 1; j++) {
    const z = j * 1.449
    b.box(steel, 0, 5.035, z, half * 1.381, 0.129, 1.12)
    b.box(black, 0, 4.977, z, half * 1.22, 0.11, 0.88)
    for (const q of [-1, 1]) b.box(0xbfecff, 0, 4.921, z + q * 0.239, half * 1.1, 0.058, 0.2, 0, 0, 0, true)
  }
}
