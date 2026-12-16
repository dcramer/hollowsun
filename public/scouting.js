import { lamplight } from './pendulums.js'
// The chart has one square per metre in the station, scaled with the arena.
export const cols = 156,
  rows = 118
export function cell(map, p) {
  const i = Math.floor(p.x / map.s + cols / 2),
    j = Math.floor(p.z / map.s + rows / 2)
  return i < 0 || i >= cols || j < 0 || j >= rows ? -1 : j * cols + i
}
// Unlit recesses beneath the galleries and around low passages. Keep the
// approach dark as well so a fleeing creature can actually break contact.
// Gallery lengths follow the architecture. The full dark section of each
// approach meets its flue before feathering out at the room threshold.
export const recesses = [
  [-34, -5, 18, 7],
  [-70, 12, 7, 14],
  [70, -10, 7, 14],
  [-44, -42, 10, 6],
  [9, -33, 12, 7],
  [48, 42, 11, 9],
  [-8, 37, 8, 8],
  [-55, -29, 8, 9],
  [52, 28, 9, 8],
  [-18, -5, 10, 6],
  [-10, -6, 8, 5],
  [31, 4, 18, 7],
  [14, 4, 12, 5],
  [-29, 23, 8, 17],
  [-21, 28, 15, 7],
  [32, -23, 8, 17],
  [22, -27, 18, 7],
  [-44, -20, 10, 14],
  [44, 19, 10, 14],
  [-4, 10, 15, 6],
  [6, -10, 16, 5],
  [-33, -31, 15, 6],
  [34, 31, 15, 6],
  [-50, 15, 8],
  [-31, -13, 8],
  [-19, 6, 7],
  [0, -11, 7],
  [12, 16, 8],
  [29, 12, 8],
  [52, -10, 8],
  [-21, -32, 7],
  [18, 32, 10],
  [-40, 0, 8.9],
  [39, -4, 10],
  [-5, 22, 10],
  [-1, -29, 8],
  [27, -12, 9],
  [-26, 13, 8],
]
export function charge(map, p, grid = map.voltage) {
  if (!grid) return 0
  const u = p.x / map.s + cols / 2 - 0.5,
    v = p.z / map.s + rows / 2 - 0.5
  const x = Math.min(cols - 2, Math.max(0, Math.floor(u))),
    z = Math.min(rows - 2, Math.max(0, Math.floor(v)))
  const a = Math.max(0, Math.min(1, u - x)),
    b = Math.max(0, Math.min(1, v - z)),
    i = z * cols + x,
    f = grid
  return (1 - b) * ((1 - a) * f[i] + a * f[i + 1]) + b * ((1 - a) * f[i + cols] + a * f[i + cols + 1])
}
export function rooted(map, p) {
  return (
    p.t === 1 &&
    p.ground &&
    p.y < 0.1 &&
    charge(map, p) < -0.24 &&
    (!map.sap || charge(map, p, map.sap) > 0.24)
  )
}
export function darkness(map, p) {
  return Math.max(
    0,
    Math.min(1, recess(map, p) + (map.outage ? charge(map, p, map.outage) : 0) - 1.12 * charge(map, p)) -
      lamplight(map, p),
  )
}
export function recess(map, p) {
  let depth = 0
  for (const [x, z, r, depthZ = r] of map.shade) {
    const dx = p.x - x,
      dz = p.z - z
    depth = Math.max(depth, 1 - (dx * dx) / (r * r) - (dz * dz) / (depthZ * depthZ))
  }
  return Math.min(1, depth * 1.5)
}
export function concealed(map, p) {
  return (
    p.t === 1 &&
    !p.kind &&
    !p.morph &&
    !p.marked &&
    !p.carrying &&
    !p.noise &&
    (p.ambush > 0 ||
      ((p.walk < 1 || (p.crouch > 0.96 && p.ground && !p.dash && p.walk < 3.45)) &&
        p.y < 5.5 &&
        darkness(map, p) > 0.68))
  )
}

// 0 is unexplored, 1 is remembered and 2 is in sight now.
export class Chart {
  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = cols
    this.canvas.height = rows
    this.ctx = this.canvas.getContext('2d')
    this.pixels = this.ctx.createImageData(cols, rows)
  }
  update(encoded) {
    if (!encoded || this.encoded === encoded) return
    this.encoded = encoded
    const packed = atob(encoded),
      data = this.pixels.data
    for (let i = 0; i < cols * rows; i++) {
      const state = (packed.charCodeAt(i >> 2) >> ((i & 3) * 2)) & 3
      data[4 * i] = 8
      data[4 * i + 1] = 10
      data[4 * i + 2] = 14
      data[4 * i + 3] = state === 2 ? 0 : state === 1 ? 159 : 255
    }
    this.ctx.putImageData(this.pixels, 0, 0)
  }
}
