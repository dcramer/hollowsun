import { assess, nextProject } from './strategy.js'
import { flank, observe, regroup, watch } from './tactics.js'
import { hearingRange } from '../public/acoustics.js'
import { canPurge } from './infestation.js'
import { deckHit } from '../public/layout.js'
import { concealed, darkness, cols, rows } from '../public/scouting.js'
import {
  hitBox,
  homes,
  clearance,
  climbs,
  inDuct,
  inBox,
  blocked,
  dist,
  alive,
  role,
  eyeHeight,
  obstacles,
  siegeTime,
  inBounds,
} from '../public/world.js'

// A visibility graph of the station. Each species uses its own all-pairs next-hop table.
export function navigation(map, pad = 0.48, station) {
  const corners = []
  for (const b of map.walls)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const u = i * (b.w / 2 + pad + 0.44),
          v = j * (b.d / 2 + pad + 0.44)
        const a = b.ux ?? 1,
          c = b.uz ?? 0
        const p = { x: b.x + a * u - c * v, z: b.z + c * u + a * v }
        if (inBounds(map, p, pad) && !map.walls.some((o) => inBox(o, p.x, p.z, pad))) corners.push(p)
      }
  // A match only swaps two spawn blocks and four door seals. During
  // startup share the expensive static ray tests across those permutations.
  // Callers editing the layout (e.g. the route survey) omit this cache.
  const fixed = station && { walls: map.walls.filter((b) => !b.home && !b.opens) }
  const moving = station && { walls: map.walls.filter((b) => b.home || b.opens) }
  const visibility =
    station &&
    corners.map(({ x, z }) => {
      const id = x + '/' + z
      if (!station.has(id)) station.set(id, { id, edges: new Map() })
      return station.get(id)
    })
  const paths = corners.map(() => new Float64Array(corners.length).fill(Infinity))
  for (let i = 0; i < corners.length; i++) {
    paths[i][i] = 0
    for (let j = 0; j < i; j++) {
      const a = corners[i],
        b = corners[j]
      if (visibility) {
        const { edges } = visibility[i],
          { id } = visibility[j]
        if (!edges.has(id)) edges.set(id, !blocked(fixed, a, b, pad))
        if (!edges.get(id) || blocked(moving, a, b, pad)) continue
      } else if (blocked(map, a, b, pad)) continue
      paths[i][j] = paths[j][i] = dist(a, b)
    }
  }
  const via = paths.map(() => corners.map((_, i) => i))
  for (let k = 0; k < corners.length; k++)
    for (let i = 0; i < corners.length; i++) {
      const row = paths[i],
        to = paths[k],
        costToK = row[k]
      if (costToK === Infinity || i === k) continue
      for (let j = 0; j < corners.length; j++) {
        const cost = costToK + to[j]
        if (cost < row[j]) {
          row[j] = cost
          via[i][j] = via[i][k]
        }
      }
    }
  // Orders and capture offsets recur, so reuse the visibility tests at the destination.
  const cache = new Map()
  return function route(a, b) {
    const direct = dist(a, b)
    if (!blocked(map, a, b, pad)) return [b]
    const key = b.x + '/' + b.z
    const starts = []
    let ends = cache.get(key)
    if (!ends) {
      ends = []
      corners.forEach((c, i) => {
        if (!blocked(map, b, c, pad)) ends.push([i, dist(c, b)])
      })
      if (cache.size > 1024) cache.clear()
      cache.set(key, ends)
    }
    corners.forEach((c, i) => {
      if (!blocked(map, a, c, pad)) starts.push([i, dist(a, c)])
    })
    let best = Infinity,
      u,
      v
    for (const [i, x] of starts)
      for (const [j, y] of ends) {
        const total = x + paths[i][j] + y
        if (total < best) {
          best = total
          u = i
          v = j
        }
      }
    if (!Number.isFinite(best) || direct < 0.5) return [b]
    const out = [corners[u]]
    while (u !== v && out.length < corners.length) {
      u = via[u][v]
      out.push(corners[u])
    }
    return [...out, b]
  }
}

// React to the same base alarm the field team hears. Take one nearby
// defender off patrol, or two if the base has already lost half its HP.
// The alarm gives the location of our core, never that of a hidden raider.
function defend(game, p) {
  const base = game.cores[p.t]
  if (!(base.alert > game.time)) return
  const distance = dist(base, p)
  let remaining = base.hp < base.max * 0.5 ? 2 : 1
  for (const q of game.players) {
    if (q.t !== p.t || q === p || !alive(q) || q.carrying || q.order || q.morph) continue
    if (!q.bot && !q.detached && game.teams[q.t].commander !== q.id) continue
    const d = dist(base, q)
    if ((d < distance || (d === distance && q.id < p.id)) && --remaining === 0) return
  }
  return { x: base.x + base.dx * 4.8, z: base.z, id: 'defend', run: true }
}
export function objective(game, p) {
  if (p.carrying) {
    const home = game.cores[p.t]
    return { x: home.x + home.dx * 4.8, z: home.z, run: true }
  }
  if (!p.t && !p.ammo && !p.reserve) {
    const depots = game.buildings.filter(
      (b) => !b.t && alive(b) && !b.offline && !b.build && ['core', 'gate', 'well'].includes(b.kind),
    )
    const home = depots.sort((a, b) => dist(a, p) - dist(b, p))[0]
    if (home)
      return {
        x: home.x + (home.kind === 'core' ? home.dx * 4.7 : 0),
        z: home.z,
        id: 'ammo' + home.id,
        run: true,
      }
  }
  const survey = game.surveys[p.t]
  if (p.order) {
    const core = [game.cores[p.t], survey.stronghold].find((b) => b && dist(b, p.order) < 4)
    return core ? { x: core.x + core.dx * 5, z: core.z } : p.order
  }
  const alarm = defend(game, p)
  if (alarm) return alarm
  if (p.bot) {
    const request = game.players.find((q) => q.call?.by === p.id)
    if (request) return { ...request.call, id: 'support' + request.id, run: true }
  }
  const { points } = game
  // Secure one near-side supply line while the rest split across the crossing rooms.
  if (game.relic && p.slot % 4 === 2) return { x: game.relic.x, z: game.relic.z, run: true }
  const team = game.teams[p.t]
  const home = points[3 + p.t],
    enemy = points[4 - p.t]
  const reserve = p.slot % 5 === 3
  const assault = team.breach || game.time > siegeTime - 60 || team.rigs >= 3
  if (reserve && (home.owner !== p.t || home.rig !== 'online' || home.contested)) return home
  // Group the two flank slots. The scout still probes a different
  // crossing, even if the pair is recalled to protect a producing rig.
  if (!assault) {
    const plan = game.plans[p.t]
    // A failed solo raid is a chance to reinforce the next crossing.
    // Help secure a second rig before risking the same trip again.
    const regrouping = p.slot === 2 && p.detour?.until > game.time && team.rigs < 2
    if (p.slot === 1 || p.slot === 4 || regrouping) {
      const n = points[plan.focus]
      if (n.owner !== p.t || n.rig !== 'online' || n.contested || plan.threats[plan.focus]) return n
      const next = plan.lanes.map((i) => points[i]).find((q) => q.owner !== p.t || q.rig !== 'online')
      if (next) return next
    }
    if (!p.t && p.slot !== 2 && (points[1].owner !== 0 || points[1].rig !== 'online' || points[1].contested))
      return points[1]
  }
  // Once the home economy is stable, let a scout slip around a contested
  // well. Otherwise the team can spend the entire opening in the ring
  // without ever checking the bay behind it.
  const scout = !survey.stronghold && p.slot === 2 && team.rigs && game.time >= 75
  if (!scout && (!assault || p.slot % 3 === 1)) {
    const target = points[game.plans[p.t].sectors[p.slot % 3]]
    if (target.owner !== p.t) return target
    if (reserve && enemy.owner !== p.t) return enemy
    const open = points.slice(0, 3).filter((n) => n.owner !== p.t)
    if (open.length && (!team.rigs || p.slot % 3 === 1 || game.time < 85))
      return open.sort((a, b) => dist(p, a) - dist(p, b))[0]
  }
  const candidates = homes[1 - p.t].filter((b) => !survey.checked.has(b.name))
  // Slots 0 and 2 are usually first through. Send them to opposite bays.
  const bay = p.slot === 2 ? 1 : p.slot % 2
  const core = survey.stronghold || candidates[bay] || candidates[0] || enemy
  // After a failed crossing, stage the next attempt at a different well.
  // Only the bot's own death location and allied reports inform the choice.
  if (p.detour && p.detour.until > game.time) {
    const via = points[p.detour.via]
    if (dist(p, via) > game.map.rad && (p.x - via.x) * (p.t ? 1 : -1) > 0)
      return { x: via.x, z: via.z, id: 'flank' + via.id, run: true }
  }
  p.detour = null
  return { x: core.x + (core.dx || 0) * 5, z: core.z, id: core.name, run: true }
}
export function reconsider(game, p) {
  if (!p.bot || p.order || p.carrying || typeof p.goal !== 'string') return
  if (!homes[1 - p.t].some((h) => h.name === p.goal) && !p.goal.startsWith('flank')) return
  const plan = game.plans[p.t]
  let best = Infinity
  for (const i of plan.lanes) {
    const via = game.points[i]
    const score =
      plan.threats[i] * 2 +
      (via.owner === p.t ? 0 : 1) +
      (Math.abs(via.z - p.z) < 15 ? 5 : 0) +
      (p.goal === 'flank' + via.id ? 4 : 0)
    if (score >= best) continue
    best = score
    p.detour = { via: i, until: game.time + 51 }
  }
}
export function think(game, p) {
  const { map, players, buildings } = game
  const dest = objective(game, p)
  const pad = clearance(p) + 0.055
  const skill = p.t ? p.k : p.u
  if (!p.path || p.goal !== dest.id || p.reroute <= game.time) {
    const angle = p.id * 2.4,
      radius = dest.run ? 0 : dest.id ? map.rad * 0.51 : 1.4
    const off = { x: dest.x + Math.cos(angle) * radius, z: dest.z + Math.sin(angle) * radius }
    p.path = game.routes[p.t ? (p.k === 4 ? 3 : p.k === 1 ? 2 : p.k === 0 ? 1 : 0) : 0](
      p,
      obstacles(map, p).some((b) => inBox(b, off.x, off.z, pad)) ? dest : off,
    )
    p.goal = dest.id
    p.reroute = game.time + 2.4 + Math.random()
  }
  while (
    p.path.length > 1 &&
    (dist(p, p.path[0]) < 0.84 || !blocked({ ...map, walls: obstacles(map, p) }, p, p.path[1], pad))
  )
    p.path.shift()
  const node = p.path[0]
  let heading = Math.atan2(node.x - p.x, p.z - node.z)
  // Approach a new build along a clear edge. Prefer the same corner
  // until the original route opens up so a bot won't zigzag at the seam.
  for (const b of map.sites) {
    if (dist(p, b) > 6 || inBox(b, node.x, node.z, pad)) continue
    const hit = hitBox(p.x, 0.1, p.z, node.x - p.x, 0, node.z - p.z, b, pad - 0.026)
    if (hit >= 1) continue
    let best = Infinity
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        const v = { x: b.x + dx * (b.w / 2 + pad + 0.19), z: b.z + dz * (b.d / 2 + pad + 0.19) }
        if (dist(v, p) < 0.17 || hitBox(p.x, 0.1, p.z, v.x - p.x, 0, v.z - p.z, b, pad - 0.038) < 1) continue
        if (obstacles(map, p).some((o) => inBox(o, v.x, v.z, pad))) continue
        const cost = dist(p, v) + dist(v, node) - (p.corner === dx + dz * 2 ? 0.36 : 0)
        if (cost < best) {
          best = cost
          heading = Math.atan2(v.x - p.x, p.z - v.z)
          p.corner = dx + dz * 2
        }
      }
    break
  }
  let enemy,
    priority = Infinity,
    near = map.s * 21 + 9
  for (const q of [...players, ...buildings]) {
    if (q.t === p.t || !alive(q) || q.safe > 0) continue
    const d = dist(p, q)
    // Troops cannot acquire a silent ambusher until they actually sweep it.
    if (!q.kind && !q.marked && !q.carrying && d > 3.6) {
      // In the open, a flank still beats the patrol's forward field of view.
      const forward = (q.x - p.x) * Math.sin(p.yaw) - (q.z - p.z) * Math.cos(p.yaw)
      if (concealed(map, q)) continue
      const heard = d < hearingRange(q)
      if (!heard && !q.noise && forward < 0.36 * d) continue
      if (!p.t && d > 6 && !q.noise && darkness(map, q) > 0.64 && !q.inBeam) continue
    }
    // A visible attacker takes priority over distant machinery. Keep moving
    // through the shield's outer band instead of firing into it from afar.
    const cost = d + (q.kind ? 7 : 0) - (q.id === p.focus ? 1.5 : 0) - (q.carrying ? 4 : 0)
    if (q.kind === 'core' && d > 13 && game.time < siegeTime && !p.t) continue
    if (
      d < map.s * 21 + 9 &&
      cost < priority &&
      !blocked(p.t ? map : game.pilotSight, p, q, 0, 1.38) &&
      deckHit(
        map,
        p.x,
        p.y + eyeHeight(map, p),
        p.z,
        q.x - p.x,
        (q.y || 0) + (q.kind ? 1.1 : eyeHeight(map, q)) - p.y - eyeHeight(map, p),
        q.z - p.z,
      ) >= 1
    ) {
      enemy = q
      near = d
      priority = cost
    }
  }
  if (p.focus !== enemy?.id) {
    p.focus = enemy?.id
    p.trackAt = game.time + (enemy?.kind ? 0 : 0.252 + 0.034 * p.slot)
    p.waitUntil = game.time + 1.5 + 0.17 * p.slot
    p.lane = null
  }
  observe(game, p, enemy)
  const input = (p.input = { f: 0, r: 0 })
  // Intermediate waypoints must never have a stopping radius larger than
  // their handoff radius. Only brake as we arrive at the final objective.
  const moving = p.path.length > 1 || dist(p, node) > 1.2
  if (climbs(p) && moving) {
    const flue = map.vents.find(
      (b) => inBox(b, p.x, p.z, 1.65) && hitBox(p.x, 0.5, p.z, node.x - p.x, 0, node.z - p.z, b, 0.05) < 1,
    )
    if (flue) {
      // Square up with the opening before climbing. Avoid changing targets
      // halfway through the wall, or dropping back to the foot of the shaft.
      const edge = flue.axis ? flue.z : flue.x
      const sign = Math.sign((flue.axis ? node.z : node.x) - edge)
      const side = flue.axis ? p.x - flue.x : p.z - flue.z
      const ahead = inDuct(map, p) ? sign * 1.4 : Math.abs(side) > 0.31 ? sign * 0.14 : sign * 0.85
      p.yaw = flue.axis ? Math.atan2(-side, -ahead) : Math.atan2(ahead, side)
      input.climb = true
      input.f = 1
      return
    }
  }
  if (moving && p.ground && map.forts.some((b) => inBox(b, p.x, p.z, pad + 1.28))) input.jump = true
  if (!p.t)
    p.vision =
      darkness(map, p) > 0.35 ||
      darkness(map, { x: p.x + 6 * Math.sin(heading), z: p.z - 6 * Math.cos(heading) }) > 0.53
  p.yaw = heading
  const retreat = regroup(game, p, enemy, near)
  if (retreat && (!enemy || role(p).mag === 1 || p.reload || !p.ammo)) return
  const withdrawal = retreat ? { yaw: p.yaw, f: input.f, r: input.r } : null
  if (p.carrying) {
    input.f = moving ? 1 : 0
    input.sprint = true
    input.skill = skill !== 3
    if (enemy && !enemy.kind && p.sighting && !p.t) {
      watch(p, map, heading, p.sighting)
      input.fire = game.time >= p.trackAt
      if (!moving) input.f = input.r = 0
    }
    return
  }
  if (!enemy && !p.order && !dest.run && canPurge(game, p)) {
    input.work = true
    p.vision = true
    return
  }
  if (skill === 2 && !p.cd) {
    input.skill = players.some(
      (q) =>
        q.t === p.t &&
        alive(q) &&
        (q.max - q.hp >= (p.t ? 40 : 32) || (!p.t && !q.reserve)) &&
        dist(q, p) < (p.t ? 7 : 10) &&
        !blocked(map, p, q, 0, 1.26),
    )
  }
  if (enemy && skill >= 3) input.skill = skill === 3 || near < (p.t ? 6.5 : 16)
  if (enemy && p.t && role(p).mag === 1) {
    p.yaw = Math.atan2(enemy.x - p.x, p.z - enemy.z)
    const y = p.y + eyeHeight(map, p)
    const aimY = enemy.kind ? Math.min(enemy.h * 0.65, y) : enemy.y + eyeHeight(map, enemy) * 0.63
    p.pitch = Math.atan2(aimY - y, near)
    const gap = near - (enemy.r || 0.35)
    input.fire = gap <= role(p).reach
    input.f = gap > role(p).reach * 0.74 ? 1 : 0
    input.sprint = gap > 5
    input.jump ||= gap > 3 && blocked(map, p, enemy, 0, 1)
    if (p.k === 0) {
      // Recover the pounce during approach. Hold a dark corner while an
      // opponent closes, then launch from beyond ordinary striking distance.
      if (
        !p.cd &&
        !p.order &&
        !p.hurt &&
        !enemy.kind &&
        near > 5 &&
        near < 19 &&
        !p.noise &&
        !p.marked &&
        darkness(map, p) > 0.71 &&
        (p.stalk < 1 || (near > 9 && game.time < p.waitUntil))
      ) {
        const pack = players.find(
          (q) =>
            q !== p &&
            q.t &&
            alive(q) &&
            q.focus === enemy.id &&
            dist(q, p) < 12 &&
            (q.dash || dist(q, enemy) < 5),
        )
        if (!pack) {
          input.f = 0
          input.crouch = true
          return
        }
      }
      input.skill = gap > 3 && gap < 9
      if (input.skill && !enemy.kind) {
        const dt = Math.min(0.28, near / 21)
        p.yaw = Math.atan2(enemy.x - p.x + dt * (enemy.vx || 0), p.z - enemy.z - dt * (enemy.vz || 0))
      }
    }
    if (p.k === 1) {
      if (!p.cd && p.hp < 65 && near < 6) {
        input.f = -1
        input.skill = true
      } else input.skill = gap > 5 && gap < 8
    }
    if (!p.order && !enemy.kind && !input.skill && gap > 3.5 && gap < 11 && p.k !== 4)
      input.r = flank(game, p, enemy) * 0.42
    return
  }
  if (!p.t && !p.ammo && !p.reserve && !p.carrying) {
    input.sprint = true
    input.f = moving ? 1 : 0
    input.skill = skill === 2
    return
  }
  if (enemy) {
    // A hunter moves several body lengths while a shooter reacts. Lead
    // a physical projectile using the last observed velocity, and give a
    // fast crossing target room to evade a tracking shot.
    const travel = p.t ? near / (p.k === 2 ? 29 : 26) : 0
    const lead = enemy.kind ? 0 : p.t ? Math.min(0.43, travel * 0.68) : near / 360 + 0.025
    if (!p.t) input.aim = near > 13 && !p.order
    const dx = enemy.x - p.x + lead * (enemy.speedX || 0),
      dz = enemy.z - p.z + lead * (enemy.speedZ || 0)
    // Track fast, lateral movement less precisely, especially while an
    // incoming hunter is airborne. A marked target is easier to follow.
    const crossing = Math.abs((enemy.vx || 0) * dz - (enemy.vz || 0) * dx) / Math.max(1, near)
    const tracking =
      !p.t && !enemy.kind && !enemy.marked ? Math.min(0.057, crossing * 0.004 + (enemy.dash ? 0.028 : 0)) : 0
    const spread = (enemy.kind ? 0.012 : 0.041) + tracking + 0.2 / Math.max(near, 2)
    p.yaw = Math.atan2(dx, -dz) + (Math.random() - 0.5) * spread * 2
    p.pitch =
      Math.atan2(
        (enemy.kind ? enemy.h * 0.55 : enemy.y + eyeHeight(map, enemy) * (enemy.k === 4 ? 1.06 : 0.77)) -
          eyeHeight(map, p) -
          p.y +
          (p.t && p.k === 2 ? 3.1 * travel * travel - 1.89 * travel + 0.12 : 0),
        near,
      ) +
      (Math.random() - 0.5) * spread
    input.fire =
      game.time >= p.trackAt &&
      (!role(p).reach || near < role(p).reach) &&
      Math.random() < (enemy.kind ? 0.98 : p.t ? 0.65 : 0.48)
    if (withdrawal) {
      // Keep shooting on the way to cover. Turning to lead the target
      // must not rotate the escape vector into the wall.
      const delta = withdrawal.yaw - p.yaw
      input.f = withdrawal.f * Math.cos(delta) - withdrawal.r * Math.sin(delta)
      input.r = withdrawal.f * Math.sin(delta) + withdrawal.r * Math.cos(delta)
      input.reload = false
      input.aim = false
      return
    }
    if ((skill === 1 && p.hp < 100) || (skill === 2 && p.hp < 78)) input.skill = true
    // Let the point player close in. A Spitter or a Vigil user hangs back
    // so the rest of the squad can screen them. Explicit orders take priority.
    const ranged = p.t ? p.k === 2 : p.k === 3
    const approach = ranged ? 14 : !p.t && p.k === 1 ? 5 : 8
    if ((near > approach && moving) || (p.order && moving) || (enemy.kind && moving && near > 4.5)) {
      input.f = Math.cos(heading - p.yaw)
      input.r = Math.sin(heading - p.yaw)
    } else if (!p.order || near < 5) {
      input.r = enemy.kind ? 0 : flank(game, p, enemy) * 0.65
      if (near < 3 || (ranged && !enemy.kind && near < 7)) input.f = -0.45
      // Save Sunstep for a hunter closing the last metres. Check the
      // retreat before committing, so a wall can still pin a patrol.
      if (!p.t && !skill && !enemy.kind && near < 5 && !p.cd) {
        const back = { x: p.x - Math.sin(p.yaw) * 4, z: p.z + Math.cos(p.yaw) * 4 }
        if (inBounds(map, back, 0.5) && !blocked(game.pilotSight, p, back, 0.45)) {
          input.skill = true
          input.f = -1
          input.r = 0
        }
      }
    }
  } else {
    p.pitch = 0
    if (moving) input.f = 1
    if (!p.order && p.sighting?.until > game.time) {
      watch(p, map, heading, p.sighting)
      if (!moving) input.f = input.r = 0
      input.sneak = true
    }
    if (p.ammo < role(p).mag * 0.4) input.reload = true
    const remaining = dist(p, dest)
    input.sprint = remaining > 13
    // One scout approaches the final doorway quietly. Hunters can bank
    // a pounce in shadow. Other members keep their pace on the ring.
    if (moving && p.slot === 2 && !dest.run && !p.order && !p.hurt && remaining < 16 && remaining > 6) {
      if (p.t && !p.k && !p.cd && darkness(map, p) > 0.7) input.crouch = true
      else input.sneak = true
    }
  }
}
export function automate(game, t) {
  const team = game.teams[t]
  if (team.commander) return
  const { eyes, contacts } = assess(game, t)
  if (team.funds < 18) return
  const owned = game.points.filter((n) => n.owner === t)
  const free = owned
    .filter((n) => !n.rig && !n.contested)
    .sort((a, b) => dist(a, game.cores[t]) - dist(b, game.cores[t]))[0]
  if (free) return game.action(t, 'tap', free)
  if (team.funds < 55) return
  const structures = game.buildings.filter(
    (b) =>
      b.t === t &&
      b.kind !== 'runner' &&
      !b.home &&
      b.kind !== 'core' &&
      b.kind !== 'tap' &&
      b.kind !== 'cover',
  )
  if (!t && !game.buildings.some((b) => !b.t && b.kind === 'well' && alive(b) && !b.offline)) {
    const base = game.cores[0]
    for (const z of [6.1, -6.1, 9, -9]) {
      if (!game.action(t, 'well', { x: base.x + base.dx * 7, z: base.z + base.dz * z })) return
    }
  }
  // Reserve the next purchase. A destroyed defence must never starve research.
  if (!team.project) {
    // Scouts and specialists get time to contest the opening. Invest in a
    // second branch before banking for a siege or the heavy deployment.
    const key = nextProject(game, t)
    if (key) return game.action(t, key)
    if (!team.tracking && team.rigs && team.rigs < 3) return game.action(t, 'tracking')
    if (!team.mantle && team.rigs) return game.action(t, 'mantle')
    if (!team.breach && team.rigs >= 2) return game.action(t, 'breach')
    if (structures.length >= 2 && team.funds >= 120) {
      const project = [
        'industry',
        'wings',
        'mantle',
        'hasten',
        'sunder',
        'renew',
        'reclaim',
        'tracking',
      ].find((k) => !team[k])
      if (project) return game.action(t, project)
    }
  }
  // Hold one approach during the opening instead of saving every last
  // resource for research while all five wells are undefended.
  if (team.project && structures.length === 0 && team.rigs && team.funds >= 100) {
    const base = game.cores[t]
    if (base.hp < base.max) {
      for (const dz of [-4, 4, 0]) {
        if (!game.action(t, 'sentry', { x: base.x + base.dx * 6, z: base.z + dz })) return
      }
    }
    const home = owned.find((n) => n.rig === 'online')
    if (home) {
      for (const dz of [3, -3, 6, -6]) {
        if (!game.action(t, 'sentry', { x: home.x + (t ? -5 : 5), z: home.z + dz })) return
      }
    }
  }
  if (t && team.rigs && structures.length && team.funds >= 77 && extendColony(game)) return
  if (team.project && team.funds < 130) return
  if (!team.breach && team.funds < 185) return
  const kind =
    structures.length === 0
      ? 'sentry'
      : owned.length && !structures.some((b) => b.kind === 'gate')
        ? 'gate'
        : structures.length % 2
          ? 'well'
          : 'sentry'
  if (structures.length >= 5) {
    if (team.funds >= 90 && !team.storm) {
      const n = game.points.find(
        (a) => contacts.filter((p) => !p.kind && dist(p, a) < 7).length >= 2 && game.surveys[t].sees(eyes, a),
      )
      if (n) game.action(t, 'storm', { x: n.x, z: n.z })
    }
    return
  }
  const zone = owned.find((n) => n.rig === 'online') || game.cores[t]
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * 6.28,
      r = game.map.range * (0.42 + 0.42 * Math.random())
    if (!game.action(t, kind, { x: zone.x + r * Math.sin(a), z: zone.z + r * Math.cos(a) })) break
  }
}

// Buy a link during research. Prefer a stranded outpost, then advance
// towards a contested well. Do not place another until the last has grown.
export function extendColony(game) {
  const { buildings, map, points } = game
  const nodes = buildings.filter((b) => b.kind === 'runner')
  if (nodes.length >= 5 || nodes.some((b) => b.build)) return false
  const lost = buildings.filter((b) => b.t && b.offline)
  const objectives = lost.length ? lost : points.filter((n) => n.owner !== 1)
  if (!objectives.length) return false
  const slots = []
  for (let i = 0; i < map.sap.length; i++) {
    if (map.sap[i] < 0.28 || map.sap[i] > 0.91 || map.voltage[i] > -0.25) continue
    const p = { x: ((i % cols) + 0.5 - cols / 2) * map.s, z: (Math.floor(i / cols) + 0.5 - rows / 2) * map.s }
    if (nodes.some((n) => dist(p, n) < 6.7)) continue
    slots.push({ p, cost: Math.min(...objectives.map((n) => dist(p, n))) })
  }
  slots.sort((a, b) => a.cost - b.cost)
  return slots.some(({ p }) => !game.action(1, 'runner', p))
}
