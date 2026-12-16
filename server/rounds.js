import { velocity, accuracy } from '../public/handling.js'
import { role, hitHeight, hitRadius } from '../public/world.js'

// The simulation tests the entire travelled segment, including its end caps.
// Intersect an upright rounded body instead of a square around each model.
export function bodyEntry(map, q, x, y, z, dx, dy, dz) {
  const h = hitHeight(map, q),
    r = hitRadius(q),
    cap = Math.min(r, h * 0.45)
  const ox = x - q.x,
    oz = z - q.z,
    oy = y - q.y
  const a = dx * dx + dz * dz,
    b = ox * dx + oz * dz,
    c = ox * ox + oz * oz - r * r
  let first = Infinity
  const det = b * b - a * c
  if (oy >= cap && oy <= h - cap && c <= 0) return 0
  if (a > 1e-9 && det >= 0) {
    const t = (-b - Math.sqrt(det)) / a
    const at = oy + dy * t
    if (t >= 0 && at >= cap && at <= h - cap) first = t
  }
  const vertical = r / cap
  for (const offset of [cap, h - cap]) {
    const v = (oy - offset) * vertical,
      u = dy * vertical
    const A = a + u * u,
      B = b + v * u,
      C = c + v * v
    const disc = B * B - A * C
    if (C <= 0) return 0
    if (B < 0 && disc >= 0) first = Math.min(first, (-B - Math.sqrt(disc)) / A)
  }
  return first
}
export function launch(game, p, x, y, z) {
  const kit = role(p),
    count = kit.pellets || 1
  const { cone, lift } = accuracy(p)
  const phase = (p.serial = (p.serial || 0) + 1) * 2.399963
  const anchor = p.yaw + Math.cos(phase) * cone * 0.64
  const tilt = p.pitch + lift + Math.sin(phase) * cone * 0.61
  p.bloom = Math.min(1, (p.bloom || 0) + [0.365, 0.87, 0.284, 1, 0.418][p.k])
  game.events.push(['report', p.id, p.k])
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + phase,
      spread = Math.sqrt(i / count) * (p.input.aim ? 0.069 : 0.109)
    const yaw = anchor + spread * Math.cos(angle),
      pitch = tilt + spread * Math.sin(angle)
    const v = velocity[p.k],
      flat = v * Math.cos(pitch)
    game.rounds.push({
      p,
      kit,
      x,
      y,
      z,
      vx: flat * Math.sin(yaw),
      vy: v * Math.sin(pitch),
      vz: -flat * Math.cos(yaw),
      left: kit.reach || 95,
      pellet: i,
      gear: p.gear,
      rewind: p.input.rewind || 0,
    })
  }
}
export function advanceRounds(game, dt) {
  let j = 0
  for (const a of game.rounds) {
    const dx = a.vx * dt,
      dy = (a.vy - 4.905 * dt) * dt,
      dz = a.vz * dt
    const len = Math.hypot(dx, dy, dz)
    const end = game.bullet(
      a.p,
      a.kit,
      a.x,
      a.y,
      a.z,
      dx / len,
      dy / len,
      dz / len,
      a.pellet,
      Math.min(a.left, len),
      a.left,
      a.gear,
      a.rewind,
    )
    if (end) continue
    a.left -= len
    a.x += dx
    a.y += dy
    a.z += dz
    a.vy -= 9.81 * dt
    game.rounds[j++] = a
  }
  game.rounds.length = j
}
