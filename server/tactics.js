import {
  alive,
  clamp,
  clearance,
  dist,
  eyeHeight,
  hitBox,
  inBounds,
  obstacles,
  role,
} from '../public/world.js'
import { deckHit, groundAt } from '../public/layout.js'
import { darkness } from '../public/scouting.js'

const direction = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))

// Choose on the slower decision clock, then turn the body on simulation ticks.
// Preserve the intended ground heading during the turn. Releasing fire when
// aligned prevents hits behind the bot while it is still facing a doorway.
export function steer(p, dt) {
  const goal = p.intent
  if (!goal) return
  const rate = p.t ? [13, 10, 8, 11, 6][p.k] : p.input.aim ? 6 : 9
  const limit = rate * dt
  p.yaw += clamp(angle(goal.yaw - p.yaw), -limit, limit)
  p.pitch += clamp(goal.pitch - p.pitch, -limit, limit)
  const delta = goal.yaw - p.yaw
  const c = Math.cos(delta),
    s = Math.sin(delta)
  const input = p.input
  input.f = goal.f * c - goal.r * s
  input.r = goal.f * s + goal.r * c
  const aligned = c > (p.t && role(p).mag === 1 ? 0.95 : 0.9985) && Math.abs(goal.pitch - p.pitch) < 0.08
  input.fire = goal.fire && aligned
  if (goal.skill && (aligned || !goal.directed)) {
    input.skill = true
    goal.skill = false
  }
}
export function setIntent(p, yaw, pitch) {
  const { f, r, fire, skill } = p.input
  p.intent = {
    yaw: p.yaw,
    pitch: p.pitch,
    f,
    r,
    fire: !!fire,
    skill,
    directed: p.t ? p.k === 0 || p.k === 1 : !p.u,
  }
  p.input.skill = false
  p.yaw = yaw
  p.pitch = pitch
}

// Local moves fit inside a clear, traversable segment. Check full body
// clearance, including constructed sites and barricades in the passage.
function clear(map, p, to) {
  const pad = clearance(p)
  if (!inBounds(map, to, pad)) return false
  const crosses = (b) =>
    b.h > p.y + 0.04 && hitBox(p.x, p.y + 0.04, p.z, to.x - p.x, 0, to.z - p.z, b, pad - 0.002) < 1
  return !obstacles(map, p).some(crosses) && !map.sites.some(crosses) && !map.forts.some(crosses)
}

function occluded(map, enemy, to, height) {
  const y = enemy.y + eyeHeight(map, enemy)
  const dx = to.x - enemy.x,
    dz = to.z - enemy.z,
    dy = groundAt(map, to.x, to.z) + height - y
  const intersects = (b) => hitBox(enemy.x, y, enemy.z, dx, dy, dz, b) < 1
  return (
    deckHit(map, enemy.x, y, enemy.z, dx, dy, dz) < 1 ||
    map.walls.some(intersects) ||
    map.sites.some(intersects) ||
    map.forts.some(intersects)
  )
}

// Try both sides of the closest doorway. Prefer a real break in sight to
// simply backing away. Save the chosen point, never a live enemy reference.
export function shelter(game, p, enemy) {
  const yaw = direction(p, enemy),
    x = Math.sin(yaw),
    z = -Math.cos(yaw)
  const friends = game.players.filter((q) => q.t === p.t && q !== p && alive(q) && dist(q, p) < 11)
  let best,
    score = -Infinity
  for (const [back, side] of [
    [2, 3],
    [2, -3],
    [0, 3],
    [0, -3],
    [4, 0],
    [4, 2],
    [4, -2],
  ]) {
    const to = { x: p.x - x * back - z * side, z: p.z - z * back + x * side }
    if (!clear(game.map, p, to)) continue
    const covered = occluded(game.map, enemy, to, eyeHeight(game.map, p))
    const fallback = !covered && !p.t && occluded(game.map, enemy, to, 0.98)
    let value = (covered ? 12 : fallback ? 8 : 0) + back * 0.4
    if (p.t) value += darkness(game.map, to) * 1.5
    for (const q of friends) {
      const range = dist(q, to)
      if (range < 1.5) value -= 4
      else if (range < 5) value += (q.t ? q.k : q.u) === 2 && !q.cd ? 3 : 0.75
    }
    if (value <= score) continue
    score = value
    best = { ...to, low: fallback, covered: covered || fallback }
  }
  return best
}

export function observe(game, p, enemy) {
  if (!enemy || enemy.kind) return
  p.sighting = {
    x: enemy.x,
    z: enemy.z,
    y: enemy.y + eyeHeight(game.map, enemy) * 0.75,
    until: game.time + 1.15,
  }
}

export function watch(p, map, heading, at) {
  // Keep watching the last contact while moving along the route.
  p.yaw = direction(p, at)
  p.pitch = Math.atan2(at.y - p.y - eyeHeight(map, p), dist(p, at))
  p.input.f = Math.cos(heading - p.yaw)
  p.input.r = Math.sin(heading - p.yaw)
}

export function regroup(game, p, enemy, near) {
  const now = game.time
  if (
    p.order ||
    p.carrying ||
    p.cling ||
    p.flight ||
    p.dash ||
    !p.ground ||
    enemy?.kind ||
    (p.t && !p.k && p.ambush) ||
    (enemy && role(p).mag === 1 && near < role(p).reach)
  ) {
    p.fallback = null
    return false
  }
  if (p.fallback && now >= p.fallback.until) p.fallback = null
  const reload = role(p).mag > 1 && (p.reload || !p.ammo) && (p.t || p.reserve)
  const wounded = p.hurt && p.hp < p.max * (p.paid ? 0.42 : 0.28)
  if (!p.fallback && enemy && near < 21 && (wounded || reload) && !(p.recoverAt > now)) {
    const point = shelter(game, p, enemy)
    p.recoverAt = now + (point ? 5 : 0.55)
    if (point) p.fallback = { ...point, until: now + Math.max(1.2, p.reload + 0.25, wounded ? 2.15 : 0) }
  }
  const point = p.fallback
  if (!point || !p.sighting) return false
  const close = dist(p, point) < 0.55
  const input = p.input
  watch(p, game.map, direction(p, point), p.sighting)
  if (close) {
    input.f = input.r = 0
    input.crouch = point.low
  }
  input.reload = p.ammo < role(p).mag * 0.5
  const ability = p.t ? p.k : p.u
  if (!p.cd && wounded && (ability === 1 || ability === 2 || (!p.t && !p.u && !close))) input.skill = true
  return true
}

// Hold a lateral move long enough for a recognizable push or flank. Two
// allies who can both see a target take opposite sides where space allows.
export function flank(game, p, enemy) {
  const now = game.time
  if (p.lane?.target === enemy.id && p.lane.until > now) return p.lane.side
  const ally = game.players.find(
    (q) =>
      q !== p &&
      q.t === p.t &&
      alive(q) &&
      q.focus === enemy.id &&
      q.lane?.target === enemy.id &&
      q.lane.until > now &&
      dist(q, p) < 10,
  )
  const preferred = ally?.lane.side ? -ally.lane.side : Math.random() < 0.5 ? 1 : -1
  const yaw = direction(p, enemy)
  let side = 0
  for (const sign of [preferred, -preferred]) {
    const to = { x: p.x + Math.cos(yaw) * 2.25 * sign, z: p.z + Math.sin(yaw) * 2.25 * sign }
    if (clear(game.map, p, to)) {
      side = sign
      break
    }
  }
  p.lane = { side, target: enemy.id, until: now + 0.42 + Math.random() * 0.45 }
  return side
}
