import { playerContact } from './hitboxes.js'
import { deckHit } from '../public/layout.js'
import { ductHeight, hitBox, role } from '../public/world.js'

// Trace the width of a slash along three parts of the arc. Keep reach
// measured from the eyes and use the same joint transforms as projectiles.
// Narrow mandibles need a more centred hit than a pair of sweeping horns.
const sweeps = {
  0: { angle: 0.27, pad: 0.14 },
  1: { angle: 0.19, pad: 0.21 },
  4: { angle: 0.29, pad: 0.34 },
}
export function meleeContact(game, p, y) {
  const { map } = game
  const { x, z, pitch, yaw } = p
  const { angle, pad } = sweeps[p.k]
  let best = role(p).reach,
    victim
  const flat = Math.cos(pitch),
    dy = Math.sin(pitch)
  for (const turn of [0, angle, -angle]) {
    const dx = flat * Math.sin(yaw + turn),
      dz = -flat * Math.cos(yaw + turn)
    let limit = Math.min(best, deckHit(map, x, y, z, dx, dy, dz))
    if (dy < 0) limit = Math.min(limit, -y / dy)
    for (const b of map.walls) limit = Math.min(limit, hitBox(x, y, z, dx, dy, dz, b))
    for (const b of map.vents) limit = Math.min(limit, hitBox(x, y - ductHeight, z, dx, dy, dz, b))
    for (const b of map.doors) limit = Math.min(limit, hitBox(x, y - 4.8, z, dx, dy, dz, b))
    let hit
    for (const b of game.buildings) {
      if (!b.hp || (b.t === p.t && b.kind !== 'cover')) continue
      const bounds = b.kind === 'cover' ? b : { x: b.x, z: b.z, w: b.r * 2, d: b.r * 2, h: b.h }
      const at = hitBox(x, y - (b.y || 0), z, dx, dy, dz, bounds)
      if (at >= limit) continue
      limit = at
      hit = b.t === p.t ? undefined : b
    }
    for (const q of game.players) {
      if (!q.hp || q.t === p.t || q.safe > 0) continue
      const contact = playerContact(q, game.time, x, y, z, dx, dy, dz, limit, pad, p.input.rewind || 0)
      if (!contact) continue
      limit = contact.at
      hit = q
    }
    if (hit) {
      best = limit
      victim = hit
    }
  }
  return victim
}
