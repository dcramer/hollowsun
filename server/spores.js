// Brood ranged attacks stay in the simulation. Sweep the full distance
// travelled each tick, including the partial segment when a spore expires.
import { deckHit } from '../public/layout.js'
import {
  alive,
  bileSeconds,
  hitRadius,
  hitHeight,
  ductHeight,
  eyeHeight,
  hitBox,
  role,
} from '../public/world.js'

import { playerContact } from './hitboxes.js'
import { multiplier } from '../public/zones.js'

function coatVisor(game, p, s, hit) {
  if (!alive(p) || game.teams[0].commander === p.id) return
  if (p.visor && game.time - p.visor[0] < bileSeconds + 0.8) return
  p.visor = [+game.time.toFixed(3), +hit.u.toFixed(2), +hit.v.toFixed(2), s.id % 17]
}
export function spit(game, p, dx, dy, dz) {
  const thorn = p.kind === 'sentry'
  const k = thorn ? 5 : p.k
  const speed = k === 3 ? 26 : thorn ? 37 : 29
  const y = thorn ? 1.95 : p.y + eyeHeight(game.map, p) - 0.12
  game.spores.push({
    id: game.serial++,
    owner: p.id,
    k,
    x: p.x,
    y,
    z: p.z,
    vx: dx * speed,
    vy: dy * speed + (k === 2 ? 1.89 : 0),
    vz: dz * speed,
    radius: k === 5 ? 0.06 : k === 3 ? 0.164 : 0.195,
    left: (thorn ? 18 : role(p).reach) / speed,
    damage: thorn ? 10 : role(p).damage * (game.teams[1].power ? 1.2 : 1),
    gear: p.gear,
    rewind: p.input?.rewind || 0,
    age: 0,
  })
  game.events.push(['spit', p.id, k])
}
export function advanceSpores(game, dt) {
  const { map, players, buildings } = game
  const targets = [...players, ...buildings].filter((q) => q.t === 0 || q.kind === 'cover')
  game.spores = game.spores.filter((s) => {
    const t = Math.min(s.left, dt)
    s.left -= t
    const gravity = s.k === 2 ? 6.2 : 0
    const dx = s.vx * t,
      dy = (s.vy - 0.5 * gravity * t) * t,
      dz = s.vz * t
    s.vy -= gravity * t
    const sweep = (box, offset = 0) => hitBox(s.x, s.y - offset, s.z, dx, dy, dz, box, s.radius)
    let at = dy < 0 ? (s.radius - s.y) / dy : dy > 0 ? (13 - s.y) / dy : Infinity
    at = Math.min(at, deckHit(map, s.x, s.y - s.radius, s.z, dx, dy, dz))
    for (const b of map.walls) at = Math.min(at, sweep(b))
    for (const vent of map.vents) at = Math.min(at, sweep(vent, ductHeight))
    for (const door of map.doors) at = Math.min(at, sweep(door, 4.8))
    let target, region
    for (const q of targets) {
      if (!alive(q) || q.safe > 0) continue
      if (!q.kind) {
        // A slow, visible spore has to remain dodgeable. Ease from the
        // shooter's view to live contacts over the first third of a second.
        const rewind = Math.round((s.rewind || 0) * Math.max(0, 1 - s.age * 3))
        const contact = playerContact(q, game.time, s.x, s.y, s.z, dx, dy, dz, at, s.radius, rewind)
        if (contact) {
          region = contact
          at = contact.at
          target = q
        }
        continue
      }
      const d = 2 * hitRadius(q)
      const hit = sweep(q.kind === 'cover' ? q : { x: q.x, z: q.z, w: d, d, h: hitHeight(map, q) }, q.y || 0)
      if (hit < at) {
        region = undefined
        at = hit
        target = q.t ? null : q
      }
    }
    const u = Math.max(0, Math.min(1, at))
    s.age += t
    s.x += dx * u
    s.y += dy * u
    s.z += dz * u
    if (at > 1 && s.left > 0) return true
    const factor = at <= 1 && s.k !== 5 ? multiplier(region?.name, true) : 1
    if (target && at <= 1) {
      const source = players.find((p) => p.id === s.owner) || buildings.find((p) => p.id === s.owner)
      const damage = s.damage * (target.kind ? 0.85 : factor)
      if (source && s.k !== 5) game.strike(target, damage, source, s.gear)
      else game.damage(target, damage, source)
      if (s.k === 2 && region?.name === 'visor') coatVisor(game, target, s, region)
    }
    game.events.push([
      'splat',
      s.owner,
      s.k,
      +s.x.toFixed(2),
      +s.y.toFixed(2),
      +s.z.toFixed(2),
      at <= 1 ? target?.id || 0 : 0,
      factor > 1,
    ])
    return false
  })
}
