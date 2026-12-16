import { charge } from './scouting.js'
import { clamp, dist, hitBox, strideSpeed } from './world.js'
import { deckHit } from './layout.js'

// The two pools use the same footprints as the water shader.
const fade = (d, inner, outer) => {
  const f = clamp((outer - d) / (outer - inner), 0, 1)
  return f * f * (3 - 2 * f)
}
export function poolDepth(p) {
  if (p.y > 0.16) return 0
  return Math.max(
    fade(Math.hypot(p.x * 0.78, p.z), 5.6, 10.8),
    fade(Math.hypot((p.x + 6.25) * 0.74, p.z + 32.5), 6.9, 13.3),
  )
}
export const defaultSteps = 0.4
export function stepMix(q, listener, quiet, land, own = defaultSteps) {
  const self = listener?.id === q.id
  const ally = listener?.t === q.t
  const weight = q.t ? [0.58, 1.06, 0.86, 0.52, 1.57][q.k] : 1
  const force = land ? 1.26 : 0.5 + 0.58 * clamp(((q.walk || 0) - 1.2) / 4.55, 0, 1)
  const amount = quiet * weight * force * (self ? 0.16 * own : ally ? 0.055 : 0.165)
  // Displace the sound of stone as the sole goes underwater. Adding a
  // second full-level transient made wading as prominent as combat.
  const wet = poolDepth(q)
  return { self, dry: amount * (1 - 0.73 * wet), wet: amount * wet * 0.81 }
}
// Do not let a modifier key silence a body still travelling at a run.
// Both sides and AI listeners use this envelope before wall attenuation.
export function stepNoise(q) {
  const crouch = q.crouch || 0
  if (!q.walking && !crouch) return 1
  const stride = strideSpeed(q)
  const momentum = clamp(((q.walk || 0) / stride - 0.64) / 0.34, 0, 1)
  const low = 1 - 0.865 * crouch
  return Math.max(momentum, q.walking ? Math.min(0.315, low) : low)
}
export function hearingRange(q, quiet = stepNoise(q)) {
  if (!q.hp || !q.ground || q.walk < 0.5 || q.ambush || q.cling || q.flight || q.dash) return 0
  const reach = q.t ? [12, 20, 16, 14, 24][q.k] : 19
  return reach * quiet
}
// Read the same two load transfers per cycle for the player and observers.
export const stepInterval = (q) => clamp((!q.t ? 1.55 : q.k === 4 ? 2 : 1.3) / q.walk, 0.16, 0.54)
export function footfall(track, q, p, now, phase) {
  const quiet = stepNoise(q)
  const range = hearingRange(q, quiet)
  if (!range || (q.hidden && q.t !== p.t) || Math.hypot(dist(p, q), (p.y || 0) - (q.y || 0)) > range) {
    track.side = 0
    return 0
  }
  // A wall can cull the mesh while a muffled step is still audible.
  if (phase == null) {
    if (now < track.next) return 0
    track.side = -(track.side || 1)
    track.next = now + stepInterval(q)
    return quiet
  }
  const side = phase < Math.PI ? 1 : -1
  if (side === track.side) return 0
  track.side = side
  if (now < track.next) return 0
  track.next = now + 0.115
  return quiet
}
export function mixAt(map, p, state, comm, stress) {
  const cistern = fade(dist(p, map.points[0]), 7, 25)
  const nave = fade(dist(p, map.points[1]), 4, 22)
  const hive = Math.max(map.bases[1] ? fade(dist(p, map.bases[1]), 6, 30) : 0, -charge(map, p))
  let room = 0
  for (const n of [...map.points, ...map.bases]) if (n) room = Math.max(room, fade(dist(p, n), 6, 18))
  const battle = comm ? 0 : stress
  const clarity = comm ? 0.46 : p.hp ? 1 : 0.35
  return {
    voices: state.end ? 0.26 : (0.044 + 0.17 * nave + 0.039 * (state.phase || 0)) * (1 - 0.72 * battle),
    siege: state.end ? 0 : Math.max(state.relic ? 0.09 : 0, battle * 0.145),
    stone: (0.086 + 0.067 * room) * clarity,
    hive: (0.014 + 0.185 * hive) * clarity,
    cistern: (0.178 * cistern + nave * 0.047) * clarity,
    space: 0.12 + 0.58 * room,
  }
}

// Only positions already present in this listener's snapshot are eligible.
export function travel(map, listener, q) {
  const dx = q.x - listener.x,
    dz = q.z - listener.z,
    y = (listener.y || 0) + 1.1,
    dy = (q.y || 0) + 0.78 - y
  const distance = Math.hypot(dx, dy, dz)
  const pan = clamp(
    (dx * Math.cos(listener.yaw) + dz * Math.sin(listener.yaw)) / Math.max(1, Math.hypot(dx, dz)),
    -1,
    1,
  )
  const behind = dz * Math.cos(listener.yaw) - dx * Math.sin(listener.yaw) > 0
  const cuts = (b) => hitBox(listener.x, y, listener.z, dx, dy, dz, b) < 0.996
  const muffled =
    map.walls.some(cuts) || map.forts.some(cuts) || deckHit(map, listener.x, y, listener.z, dx, dy, dz) < 1
  return {
    pan: pan * (muffled ? 0.51 : 0.93),
    gain: (muffled ? 0.24 : 1) / (1 + 0.16 * distance + 0.006 * distance * distance),
    cutoff: (muffled ? 690 : behind ? 7600 : 18300) / (1 + distance * 0.053),
    delay: distance / 343,
  }
}
