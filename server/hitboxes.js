import { Object3D, Matrix4, Vector3 } from 'three'
import skeletons from '../art/orbit/bones.json' with { type: 'json' }
import { poseCore } from '../public/posture.js'
import { regions } from '../public/zones.js'
import { brood, ability } from '../public/world.js'

// Simulate just the bones carrying hit regions. Keep transforms out of
// network snapshots and avoid decoding any render mesh on the server.
const rigs = new WeakMap()
// Six ticks at 30 Hz. Store the evaluated transforms, including the phase
// of a climb or pounce, instead of reconstructing a new pose from position.
export const maxRewind = 6
export function rewindTicks(now, seen, rtt) {
  if (!Number.isFinite(seen) || !Number.isFinite(rtt) || rtt < 0 || seen > now + 0.006 || now - seen > 0.35)
    return 0
  // One extra tick for the renderer's smoothing. The client can identify
  // its snapshot, but the server's own ping limits how far back it may go.
  return Math.max(0, Math.min(maxRewind, Math.round((now - seen) * 30) + 1, Math.round(rtt * 0.03) + 1))
}
export function rememberPose(p, d) {
  if (p.safe || p.morph) {
    d.history = undefined
    return
  }
  d.history ??= []
  const slot = Math.round(d.time * 30) % (maxRewind + 1)
  const old = (d.history[slot] ??= { volumes: d.volumes.map((v) => ({ ...v, inverse: new Matrix4() })) })
  old.time = d.time
  old.crouch = p.crouch
  for (let i = 0; i < d.volumes.length; i++) old.volumes[i].inverse.copy(d.volumes[i].inverse)
}
function rig(p, k) {
  const root = new Object3D(),
    parts = {}
  const needed = new Set(regions[k].map((r) => r.bone))
  const skeleton = skeletons[k]
  for (let i = skeleton.length - 1; i >= 0; i--) {
    const [name, parent] = skeleton[i]
    if (needed.has(name) && parent >= 0) needed.add(skeleton[parent][0])
  }
  for (const [name, parent, x, y, z] of skeleton) {
    if (!needed.has(name)) continue
    const joint = (parts[name] = new Object3D())
    joint.name = name
    const rest = (joint.userData.rest = new Vector3(x, y, z))
    const anchor = parent < 0 ? root : parts[skeleton[parent][0]]
    joint.position.copy(rest)
    if (parent >= 0) joint.position.sub(anchor.userData.rest)
    joint.userData.home = joint.position.clone()
    anchor.add(joint)
  }
  const volumes = regions[k].map(({ bone, name, center, radius }) => {
    const joint = bone === 'feet' ? root : parts[bone]
    const c = new Vector3(...center)
    if (joint !== root) c.sub(joint.userData.rest)
    return { joint, name, c, radius, feet: bone === 'feet', inverse: new Matrix4() }
  })
  const d = { k, root, parts, volumes, coreOnly: true }
  rigs.set(p, d)
  return d
}
export function resetPose(p) {
  rigs.delete(p)
}
export function posePhase(p) {
  return rigs.get(p)?.phase
}
export function updatePose(p, seconds, dt, map) {
  const k = p.t ? p.k : 5
  let d = rigs.get(p)
  if (!d || d.k !== k) d = rig(p, k)
  const { root } = d
  root.position.set(p.x, p.y, p.z)
  if (p.cling) {
    const angle = ((2 - p.cling) * Math.PI) / 2
    root.rotation.set(Math.PI / 2, angle, 0, 'YXZ')
    root.position.x -= (p.grip || 0.32) * Math.sin(angle)
    root.position.z -= (p.grip || 0.32) * Math.cos(angle)
  } else root.rotation.set(0, -p.yaw, 0, 'YXZ')
  d.skill = p.cd ? Math.max(0, 1 - 1.7 * (ability(p).cd - p.cd)) : 0
  d.side = p.swingSide
  const bite = p.t && p.cool ? 1 - p.cool / brood[k].delay : 0
  if (map) d.map = map
  poseCore(d, p, seconds, bite, dt, d.map)
  root.updateMatrixWorld()
  for (const volume of d.volumes) volume.inverse.copy(volume.joint.matrixWorld).invert()
  d.x = p.x
  d.y = p.y
  d.z = p.z
  d.angle = p.yaw
  d.cling = p.cling
  d.time = seconds
  return d
}

const origin = new Vector3(),
  step = new Vector3()
// Intersect the actual swept segment with each joint's ellipsoid. Transform
// its direction without normalizing so the caller's time units survive.
export function playerContact(p, time, x, y, z, dx, dy, dz, limit, pad = 0, rewind = 0) {
  let d = rigs.get(p)
  const atTick = Math.round(time * 30) - rewind
  const old = rewind && d?.history?.[atTick % (maxRewind + 1)]
  if (old && d.k === (p.t ? p.k : 5) && Math.round(old.time * 30) === atTick) d = old
  else if (
    !d ||
    d.time !== time ||
    d.k !== (p.t ? p.k : 5) ||
    d.x !== p.x ||
    d.y !== p.y ||
    d.z !== p.z ||
    d.angle !== p.yaw ||
    d.cling !== p.cling
  )
    d = updatePose(p, time, 0)
  let hit
  for (const { inverse, c, name, radius, feet } of d.volumes) {
    const m = inverse.elements
    step.set(
      dx * m[0] + dy * m[4] + dz * m[8],
      dx * m[1] + dy * m[5] + dz * m[9],
      dx * m[2] + dy * m[6] + dz * m[10],
    )
    // Only the exterior of the faceplate can catch a splash.
    if (name === 'visor' && step.z <= 0.38 * step.length()) continue
    const low = feet ? 1 - 0.4 * (d.crouch ?? p.crouch ?? 0) : 1
    origin.set(x, y, z).applyMatrix4(inverse).sub(c)
    if (feet) origin.y += c.y * (1 - low)
    const w = radius[0] + pad,
      h = radius[1] * low + pad,
      l = radius[2] + pad
    const ox = origin.x / w,
      oy = origin.y / h,
      oz = origin.z / l
    const vx = step.x / w,
      vy = step.y / h,
      vz = step.z / l
    const a = vx * vx + vy * vy + vz * vz,
      b = ox * vx + oy * vy + oz * vz,
      c0 = ox * ox + oy * oy + oz * oz - 1
    const det = b * b - a * c0
    if (det < 0 || (b >= 0 && c0 > 0)) continue
    const at = c0 <= 0 ? 0 : (-b - Math.sqrt(det)) / a
    if (at >= limit) continue
    limit = at
    hit = { name, at, u: ox + vx * at, v: oy + vy * at }
  }
  return hit
}
