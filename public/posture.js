import { sampleAction } from './motion.js'
import { stanceDrop, clamp } from './world.js'

function smoothstep(x, a, b) {
  const f = clamp((x - a) / (b - a), 0, 1)
  return f * f * (3 - 2 * f)
}

// Both the live mesh and the lightweight server skeleton evaluate these
// Blender tracks. Limbs, cloth and equipment remain client-side.
export function poseCore(d, q, time, attack, dt) {
  const { parts } = d
  const k = q.t ? q.k : 5
  const power = Math.sin((d.skill || 0) * Math.PI)
  const damp = (v, goal, rate) => goal + ((v ?? goal) - goal) * Math.exp(-rate * dt)
  const air = (d.air = damp(d.air, +(!q.ground && !q.cling), 14))
  const duck = (d.duck = damp(d.duck, q.crouch || 0, 22))
  const speed = Math.min(q.cling ? Math.abs(q.vy || 0) : q.walk || 0, 7.3)
  const yaw = -(d.yaw ?? -(q.yaw || 0)),
    sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const vx = q.vx || 0,
    vz = q.vz || 0,
    v = Math.hypot(vx, vz)
  const moving = (d.gait = damp(
    d.gait,
    smoothstep(speed, 0.06, (k === 5 ? 3.45 : 3.16) * (1 - 0.58 * duck)) *
      (1 - air * 0.86) *
      (q.dash ? 0.16 : 1),
    14,
  ))
  if (v > 0.07 || q.cling) {
    d.forward = damp(d.forward, q.cling ? 1 : (vx * sin - vz * cos) / v, 11)
    d.sideways = damp(d.sideways, q.cling ? 0 : (vx * cos + vz * sin) / v, 11)
  }
  d.forward ??= 1
  d.sideways ??= 0
  sampleAction(d, k, q, speed, dt)
  const keys = d.keys
  const stride = (d.poseWeight = k === 3 ? 0.33 + 0.67 * air : moving + (1 - moving) * d.special)
  const turn = Math.sin(yaw - (d.previousYaw ?? yaw)) / Math.max(dt, 0.001)
  d.previousYaw = yaw
  d.lean = damp(d.lean, clamp(turn * 0.094, -0.45, 0.45), 9)
  d.drag = damp(d.drag, d.lean, 5)
  d.pitch = damp(d.pitch, clamp(q.pitch || 0, -0.88, 0.88), 12)
  const { body, head } = parts
  body.position.copy(body.userData.home)
  const breath = Math.sin(time * [4.87, 2.46, 3.15, 3.88, 1.43, 2.03][k] + (q.id ?? 0))
  const load = keys.body
  const still = 1 - stride
  const bend = k === 5 ? 0.457 * duck : stanceDrop({ crouch: duck, t: 1, k })
  const lower = k === 5 || k === 0 ? bend * still : bend * (1 - stride * 0.27)
  body.position.x += load[0] * stride
  body.position.y += load[1] * stride - lower + [0.006, 0.017, 0.013, 0.02, 0.035, 0.008][k] * breath
  body.position.z += load[2] * stride + (k === 5 ? 0.113 * duck * still : 0)
  body.rotation.set(load[3] * stride + 0.014 * breath, load[4] * stride + 0.27 * d.lean, load[5] * stride)
  head.rotation.set(
    keys.head[0] * stride + 0.45 * d.pitch + 0.017 * breath - attack * 0.22,
    keys.head[1] * stride + 0.043 * Math.sin(time * 2.1 + (q.id ?? 0)) * still - d.lean * 0.67,
    keys.head[2] * stride,
  )
  const stagger = d.stagger || 0
  d.stagger = stagger * Math.exp(-dt * 13)
  if (d.lastVertical < -2.5 && q.ground) d.compress = Math.min(1, -d.lastVertical / 9)
  d.lastVertical = q.vy || 0
  d.compress = (d.compress || 0) * Math.exp(-dt * 11)
  const impulse = (d.thrust = damp(d.thrust, q.dash ? 1 : 0, 17))
  body.position.y -= d.compress * [0.07, 0.11, 0.075, 0.06, 0.23, 0.14][k]
  body.position.z += stagger * 0.09
  head.rotation.x += stagger * 0.29 - 0.18 * d.compress
  head.rotation.z += stagger * (d.flinchSide || 1) * 0.14
  body.rotation.z += stagger * (d.flinchSide || 1) * 0.101
  if (parts.jaw) parts.jaw.rotation.x = -0.033 - 0.46 * attack
  if (k === 5) {
    body.rotation.x +=
      still * (-0.034 - 0.528 * duck) +
      0.23 * d.pitch +
      stagger * 0.14 -
      0.17 * impulse +
      (d.recoil || 0) * 0.065
    head.rotation.x += still * 0.39 * duck
  } else {
    body.position.z -= [0.116, 0.204, 0.068, 0.089, 0.152][k] * attack
    body.rotation.x += stagger * 0.134 - impulse * 0.147 - air * 0.068
    if (k === 0) body.position.z -= impulse * 0.16
    if (k === 1) {
      head.rotation.x += 0.18 * impulse
      body.rotation.z += 0.075 * attack * (d.side ? 1 : -1)
      head.rotation.y += 0.19 * attack * (d.side ? 1 : -1)
    }
    if (k === 2) body.rotation.x += 0.21 * attack + 0.19 * power
    if (k === 3) {
      body.rotation.z += d.sideways * moving * 0.19 + 0.69 * d.lean
    }
    if (k === 4) {
      body.rotation.x -= 0.11 * attack
      head.rotation.x += 0.32 * attack - 0.16 * power
    }
    for (let i = 0; i < 3; i++) {
      const part = parts['tail' + i]
      if (part) {
        const spit = k === 2,
          curl = keys[part.name]
        part.rotation.y =
          curl[1] * stride +
          still * (spit ? 0.091 : 0.17) * Math.sin(time * 3.2 - i * 0.93) +
          (i ? d.drag : d.lean) * 0.49
        part.rotation.x =
          curl[0] * stride +
          0.037 * Math.sin(time * 4.66 - i * 0.52) -
          attack * (spit ? (i === 2 ? 0.291 : 0.046) : 0.124) +
          power * 0.117
      }
    }
  }
  d.breath = breath
  d.power = power
}
