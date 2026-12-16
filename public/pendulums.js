import { hitBox } from './world.js'
import { charge } from './scouting.js'
// A pivot and swing axis per passage. The suspension length sets the period.
// Floor contact runs ahead of the lamp as its downward cone tilts.
const anchors = [
  [-51.8, 17.5, 1],
  [-32, -16, 0],
  [-14, 4, 1],
  [-1, -9, 0],
  [11, 15, 0],
  [30, 16, 0],
  [52, -8, 0],
  [-18, -32, 0],
  [19, 32, 0],
  [-46, 0, 1],
  [46, -3, 1],
  [1, 5, 0],
  [-6, 22, 0],
  [-1, -29, 1],
  [27, -16, 0],
  [-28, 13, 1],
  [26, 45.5, 0],
  // Fixed task lamps above the two refit lanes and Uplink's inner sill.
  // Install them in both bays, including the vacant one. Power cuts can
  // knock them out and simply seeing a lamp cannot disclose the base.
  [-54, 25.8, null],
  [-50.8, -17.6, null],
  [-54, -11.8, null],
]
export function swing(map, time) {
  const lights = (map.lamps ??= anchors.map(([x, z, axis], i) => ({
    ax: x * map.s,
    az: z * map.s,
    axis,
    length: z > 40 ? 4.66 : 7.55 + 0.27 * (i % 4),
  })))
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i],
      t = time * Math.sqrt(9.81 / l.length) + i * 1.63
    l.angle = l.axis === null ? 0 : (0.345 + 0.061 * Math.sin(t * 0.29)) * Math.sin(t)
    const r = l.length * Math.sin(l.angle)
    l.x = l.ax + (l.axis ? 0 : r)
    l.z = l.az + (l.axis ? r : 0)
    l.y = 12.35 - l.length * Math.cos(l.angle)
    const throwToGround = l.y * Math.tan(l.angle)
    l.fx = l.x + (l.axis ? 0 : throwToGround)
    l.fz = l.z + (l.axis ? throwToGround : 0)
    const energy = charge(map, l),
      loss = map.outage ? charge(map, l, map.outage) : 0
    const level = Math.max(0, 1 + Math.min(0, energy) * 1.85 - loss)
    l.power = level * (0.92 + 0.058 * Math.sin(t * 8) + 0.023 * Math.sin(t * 17) + Math.max(0, energy) * 0.59)
  }
  return lights
}
export function lamplight(map, p) {
  let strength = 0
  if (map.lamps)
    for (const l of map.lamps) {
      const y = p.y || 0
      if (y >= l.y || l.power === 0) continue
      const width = 1 - y / l.y
      const dx = (l.x - p.x) / width + (l.fx - l.x),
        dz = (l.z - p.z) / width + (l.fz - l.z)
      const d2 = dx * dx + dz * dz
      if (d2 >= 12.25) continue
      const obscured = (b) => hitBox(l.x, l.y, l.z, p.x - l.x, y + 0.08 - l.y, p.z - l.z, b) < 0.999
      if (map.solids.some(obscured) || map.forts.some(obscured) || map.sites.some(obscured)) continue
      const a = Math.max(0, Math.min(1, (12.25 - d2) / 11))
      strength = Math.max(strength, l.power * a * a * (3 - 2 * a))
    }
  return strength
}
