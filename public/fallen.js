import * as T from '/three/build/three.module.min.js'
import { inBox, body } from './world.js'

// Retire the actual skeleton visible in the previous frame. Hidden opponents
// have no position on the death snapshot, and never create an extra contact.
const foot = new T.Vector3(),
  target = new T.Quaternion(),
  turn = new T.Euler()
const ease = (x) => T.MathUtils.smoothstep(x, 0, 1)

function support(map, x, z, y) {
  let ground = 0
  for (const boxes of [map.solids, map.forts, map.sites])
    for (const b of boxes) {
      if (b.h <= y + 0.09 && b.h > ground && inBox(b, x, z)) ground = b.h
    }
  return ground
}

export function collapse(actor, map) {
  const d = actor.userData
  const p = d.lastPose
  const k = p.t ? p.k : 5
  const mesh = actor.children[0]
  const side = p.id % 2 ? 1 : -1
  const size = p.t ? body[k].height : 1.94
  const start = actor.position.clone(),
    velocity = new T.Vector3(p.vx || 0, Math.min(p.vy || 0, 0), p.vz || 0)
  velocity.x *= 0.49
  velocity.z *= 0.49
  const baseYaw = d.yaw ?? -p.yaw
  const rest = d.rig.bones.map((b) => b.quaternion.clone())
  const goal = d.rig.bones.map((b) => {
    const sign = b.name.includes('l') ? -1 : 1
    let x = 0,
      y = 0,
      z = 0
    if (b.name === 'head') {
      x = -0.37
      y = 0.39 * side
      z = -0.21 * side
    }
    if (b.name === 'jaw') x = -0.39
    if (b.name === 'mantle') x = -0.08
    if (b.name.startsWith('wing')) {
      y = sign * 0.81
      z = sign * 0.27
    }
    if (b.name.startsWith('train')) x = -1.25
    if (b.name.startsWith('tail')) {
      y = 0.37 * side
      x = -0.09
    }
    if (b.name.startsWith('claw')) {
      y = sign * 0.52
      x = 0.28
    }
    if (/^(front|rear)/.test(b.name)) {
      const n = Number(b.name.at(-1))
      if (k === 5) {
        x = [0.48, -0.74, 0.24][n] * (sign === side ? 1 : 0.47)
        z = [0.22, -0.12, 0.03][n] * sign
      } else {
        x = (b.name.startsWith('front') ? 1 : -1) * [0.67, -0.83, 0.44][n]
        z = sign * [0.35, -0.52, 0.17][n]
      }
    }
    return new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
  })
  const startRotation = actor.quaternion.clone()
  d.shield.visible = d.lod.visible = false
  mesh.visible = true
  const hand = !p.t && d.fittings.children[0]
  const base = hand ? hand.quaternion.clone() : null
  const restHeight = mesh.geometry.attributes.position.count
  let age = 0,
    ground = support(map, start.x, start.z, start.y),
    offset = 0
  return function advance(dt, comm) {
    age += dt
    if (age > 4.7) return false
    actor.visible = !comm
    const duration = [0.37, 0.61, 0.51, 0.77, 0.86, 0.71][k]
    const stage = age / duration
    if (stage < 1.7) {
      const limp = ease(stage * 1.39),
        rotation = ease((stage - 0.08) / 0.92)
      for (let i = 0; i < rest.length; i++) d.rig.bones[i].quaternion.copy(rest[i]).slerp(goal[i], limp)
      if (hand) hand.quaternion.copy(base).slerp(target.setFromEuler(turn.set(-0.46, 1.4, side * 0.19)), limp)
      const rock = stage < 1 ? 0 : Math.sin((stage - 1) * 10) * Math.exp(-6 * (stage - 1)) * 0.16
      const pitch = k === 5 ? -1.55 : k === 3 ? -0.47 : -0.16
      const roll = k === 5 ? 0.24 : k === 3 ? 0.64 : 1.34
      target.setFromEuler(turn.set(pitch + rock, baseYaw + side * 0.16, side * (roll + rock), 'YXZ'))
      actor.quaternion.copy(startRotation).slerp(target, rotation)
      // Estimate the ground plane of the deforming hull. Discard stray
      // cloth and the tips of long claws as supporting points.
      actor.updateMatrixWorld(true)
      const samples = (d.landSamples ??= new Float32Array(180))
      for (let i = 0; i < samples.length; i++) {
        mesh.getVertexPosition(Math.floor((restHeight * i) / samples.length), foot)
        samples[i] = foot.applyQuaternion(actor.quaternion).y
      }
      samples.sort()
      offset = -samples[4] * limp
    }
    if (stage < 2 || start.y > ground) {
      const vx = velocity.x * dt,
        vz = velocity.z * dt
      if (!map.solids.some((b) => b.h > start.y + 0.1 && inBox(b, start.x + vx, start.z + vz, 0.18))) {
        start.x += vx
        start.z += vz
      }
      ground = support(map, start.x, start.z, start.y)
      velocity.y -= 23 * dt
      start.y = Math.max(ground, start.y + velocity.y * dt)
      velocity.multiplyScalar(Math.exp(-(start.y <= ground ? 8 : 1.5) * dt))
      if (start.y <= ground) velocity.y = 0
    }
    actor.position.copy(start)
    actor.position.y += offset - (size + 0.4) * ease((age - 3.9) / 0.8)
    d.contact.visible = start.y <= ground && age < 4.12
    if (d.contact.visible) {
      d.contact.quaternion
        .copy(actor.quaternion)
        .invert()
        .multiply(target.setFromEuler(turn.set(-Math.PI / 2, baseYaw, 0)))
      d.contact.position
        .set(0, ground + 0.019 - actor.position.y, 0)
        .applyQuaternion(target.copy(actor.quaternion).invert())
    }
    return true
  }
}
