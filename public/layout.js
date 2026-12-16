// Survey coordinates run east (+x) and south (+z). Trace the inside face of
// every outer wall clockwise, and the open shafts counter-clockwise. This
// single survey drives collision, the floor mesh, the charts and the roofline.
const outline = [
  // West gatehouse, broken north stair, and the library's projecting turret.
  [-76, -4],
  [-70, -10],
  [-60, -10],
  [-60, -18],
  [-65, -23],
  [-65, -29],
  [-57, -37],
  [-54, -37],
  [-54, -44],
  [-48, -50],
  [-40, -50],
  [-40, -47],
  [-14, -47],
  // High apse of the Coolant.
  [-14, -51],
  [-9, -56],
  [-1, -56],
  [5, -50],
  [5, -43],
  [12, -36],
  [21, -36],
  [25, -41],
  [32, -41],
  [36, -35],
  [46, -35],
  [50, -30],
  // Dock B curls backwards into the east gatehouse.
  [52, -30],
  [57, -35],
  [66, -35],
  [74, -27],
  [74, -17],
  [73, -11],
  [73, -7],
  [76, -4],
  [76, 3],
  [69, 10],
  [62, 10],
  [62, 18],
  // Red chapel and long southern span.
  [67, 23],
  [67, 29],
  [58, 38],
  [55, 38],
  [55, 46],
  [48, 53],
  [40, 53],
  [40, 49],
  [12, 49],
  // Split orchard, funeral garden and the hooked Dock A passage.
  [12, 54],
  [6, 57],
  [0, 54],
  [-2, 47],
  [-10, 43],
  [-12, 36],
  [-22, 36],
  [-27, 40],
  [-33, 40],
  [-38, 36],
  [-47, 36],
  [-54, 42],
  [-61, 42],
  [-69, 34],
  [-69, 23],
  [-74, 18],
  [-74, 11],
  [-69, 6],
  [-76, 2],
]
const shafts = [
  [
    [-40, -41],
    [-40, -34],
    [-29, -32],
    [-24, -35],
    [-14, -35],
    [-14, -41],
  ],
  [
    [12, 42],
    [40, 42],
    [40, 34],
    [34, 33],
    [29, 36],
    [20, 35],
    [12, 37],
  ],
  [
    [-65, 7],
    [-68, 12],
    [-65, 18],
    [-61, 19],
    [-61, 7],
  ],
  [
    [61, -17],
    [61, -6],
    [65, -6],
    [68, -11],
    [66, -17],
  ],
]
// Parallel sides flank the climbing spans. Distances along the deck are
// measured from either foot, so the simulation and the mesh share one slope.
export function outlineOf(s) {
  const contours = [outline, ...shafts].map((loop) => loop.map(([x, z]) => [x * s, z * s]))
  const bridges = [
    [-27, -44, 26, 6, 2.85],
    [26, 45.5, 28, 7, 3.6],
  ].map(([x, z, w, d, h]) => ({
    x: x * s,
    z: z * s,
    w: w * s,
    d: d * s,
    h,
    run: 9 * s,
  }))
  return { contours, bridges }
}

export function masonry(x, z, X, Z, depth = 1.6) {
  const length = Math.hypot(X - x, Z - z)
  const ux = (X - x) / length,
    uz = (Z - z) / length
  // Local X follows the wall. Local +Z faces the floor.
  return {
    kind: 'wall',
    x: (x + X) / 2 + (uz * depth) / 2,
    z: (z + Z) / 2 - (ux * depth) / 2,
    w: length + 0.4,
    d: depth,
    h: 13,
    ux,
    uz,
  }
}
export function enclose({ contours, bridges }, walls) {
  for (const loop of contours)
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i],
        b = loop[(i + 1) % loop.length]
      const wall = masonry(...a, ...b)
      wall.outer = true
      wall.span = bridges.findIndex(
        (c) => Math.abs(wall.x - c.x) < 0.01 && Math.abs(Math.abs(c.z - a[1]) - c.d / 2) < 0.01,
      )
      walls.push(wall)
    }
}
export function inside(contours, x, z) {
  let yes = false
  for (const ring of contours) {
    let [u, v] = ring.at(-1)
    for (const [a, b] of ring) {
      if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) yes = !yes
      u = a
      v = b
    }
  }
  return yes
}

export function deckHeight(b, x) {
  return b.h * Math.max(0, Math.min(1, (b.w / 2 - Math.abs(x - b.x)) / b.run))
}
export function groundAt(map, x, z) {
  for (const b of map.bridges) {
    if (Math.abs(z - b.z) <= b.d / 2 && Math.abs(x - b.x) < b.w / 2) return deckHeight(b, x)
  }
  return 0
}
// Each deck is a convex solid bounded above by a horizontal plane and
// the two inclined planes. Clip the ray against all three and the sides.
export function deckHit(map, x, y, z, dx, dy, dz) {
  let result = Infinity
  for (const b of map.bridges) {
    let lo = 0,
      hi = Infinity
    const clip = (a, delta) => {
      if (delta > 0) hi = Math.min(hi, -a / delta)
      else if (delta < 0) lo = Math.max(lo, -a / delta)
      else if (a > 0) hi = -1
    }
    const slope = b.h / b.run
    clip(y - b.h, dy)
    clip(-y, -dy)
    for (const side of [-1, 1]) {
      clip(side * (z - b.z) - b.d / 2, side * dz)
      clip(y + slope * (side * (x - b.x) - b.w / 2), dy + side * dx * slope)
    }
    if (lo <= hi) result = Math.min(result, lo)
  }
  return result
}

// Rasterise an oriented footprint into a survey, propagation or shadow grid.
// Visit a cell if the projected wall covers any of its interior.
export function raster(map, b, cols, rows, visit) {
  const du = (2 * map.w) / cols,
    dv = (2 * map.d) / rows
  const a = Math.abs(b.ux ?? 1),
    c = Math.abs(b.uz ?? 0)
  const w = (a * b.w + c * b.d) / 2,
    d = (a * b.d + c * b.w) / 2
  const x0 = Math.max(0, Math.floor((b.x - w + map.w) / du + 0.00001)),
    x1 = Math.min(cols, Math.ceil((b.x + w + map.w) / du - 0.00001))
  const z0 = Math.max(0, Math.floor((b.z - d + map.d) / dv + 0.00001)),
    z1 = Math.min(rows, Math.ceil((b.z + d + map.d) / dv - 0.00001))
  for (let j = z0; j < z1; j++)
    for (let i = x0; i < x1; i++) {
      if (b.ux !== undefined) {
        const x = du * (i + 0.5) - map.w - b.x,
          z = dv * (j + 0.5) - map.d - b.z
        if (
          2 * Math.abs(x * b.ux + z * b.uz) >= b.w + a * du + c * dv ||
          2 * Math.abs(z * b.ux - x * b.uz) >= b.d + a * dv + c * du
        )
          continue
      }
      visit(j * cols + i)
    }
}
