import { groundAt } from './layout.js'

// Convert a planted pad from rig space to the deck and back. Only lock
// during the contact portion of a stride. A jump, a sharp change of
// direction or an interrupted animation must release the foot immediately.
export function fitPad(map, root, yaw, step, foot, planted) {
  if (!map) {
    foot.locked = false
    return 0
  }
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  let x = root.x + c * step.x + s * step.z
  let z = root.z - s * step.x + c * step.z
  if (planted && foot.locked) {
    const dx = foot.x - x,
      dz = foot.z - z
    if (dx * dx + dz * dz < 0.19 ** 2) {
      step.x += dx * c - dz * s
      step.z += dx * s + dz * c
      x = foot.x
      z = foot.z
    }
  }
  foot.locked = planted
  foot.x = x
  foot.z = z
  const height = groundAt(map, x, z)
  const rise = height - groundAt(map, root.x, root.z)
  // A paw hanging over a catwalk edge shouldn't dive to the floor below.
  if (Math.abs(rise) > 0.4 * Math.abs(x - root.x) + 0.01) return 0
  step.y += rise
  const slope = (groundAt(map, x + 0.09, z) - groundAt(map, x - 0.09, z)) / 0.18
  return Math.abs(slope) < 0.55 ? slope : 0
}
