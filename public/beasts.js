import { sampleAction } from './motion.js'
import * as T from '/three/build/three.module.min.js'
import { sculpt } from './sculpt.js'
import data from './art/orbitalBodies.js'
import { characterMaterial } from './character.js'
import { stanceDrop } from './world.js'
import { equip } from './knights.js'
import { upperBody } from './vanguard.js'

const geometry = []
const materials = data.map((_, k) => characterMaterial(k))
// Bend the fabric, plume and the outer third of either wing without moving
// the rigid plates or wing root. Redistribute the parent's existing weight.
function flex(k, mesh, bones, parts, initialize) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes
  function hinge(name, parentName, x, y, z, attenuation) {
    const parent = parts[parentName]
    const joint = (parts[name] = new T.Bone())
    joint.name = name
    joint.position.set(x, y, z).sub(parent.userData.rest)
    joint.userData.home = joint.position.clone()
    joint.userData.rest = new T.Vector3(x, y, z)
    parent.add(joint)
    const source = bones.indexOf(parent),
      dest = bones.length
    bones.push(joint)
    if (!initialize) return
    const indices = skinIndex.array,
      w = skinWeight.array
    for (let i = 0; i < position.count; i++) {
      const fraction = attenuation(position.getX(i), position.getY(i), position.getZ(i))
      if (!fraction) continue
      let src,
        small = -1
      for (let j = i * 4; j < i * 4 + 4; j++) {
        if (indices[j] === source && w[j] > 0) src = j
        else if (small < 0 || w[j] < w[small]) small = j
      }
      if (src === undefined || small < 0 || w[src] < 0.12) continue
      const amount = w[src] * fraction
      if (amount <= w[small]) continue
      w[src] -= amount - w[small]
      indices[small] = dest
      w[small] = amount
    }
  }
  const ease = T.MathUtils.smoothstep
  if (k === 3)
    for (const [lr, side] of [
      ['l', 1],
      ['r', -1],
    ])
      hinge(
        'tip' + lr,
        'wing' + lr,
        0.54 * side,
        1.02,
        0.025,
        (x, y) => ease(x * side, 0.39, 0.866) * ease(y, 0.47, 0.82),
      )
  if (k === 5) {
    upperBody(bones, parts)
    hinge('crest', 'head', 0.035, 1.871, 0.035, (x, y, z) => ease(y, 1.49, 1.71) * ease(z, 0.076, 0.249))
    hinge('hem', 'mantle', 0, 0.79, 0.233, (x, y) => 1 - ease(y, 0.35, 0.98))
  }
}

export function armor(t, index) {
  const k = t ? index : 5,
    group = new T.Group()
  const initialize = !geometry[k]
  const mesh = new T.SkinnedMesh((geometry[k] ??= sculpt(data[k][1], data[k][2], data[k][3])), materials[k])
  const bones = [],
    parts = {}
  for (const [name, parent, x, y, z] of data[k][0]) {
    const b = (parts[name] = new T.Bone())
    b.name = name
    b.position.set(x, y, z)
    if (parent >= 0) b.position.sub(new T.Vector3(...data[k][0][parent].slice(2)))
    ;(parent < 0 ? mesh : bones[parent]).add(b)
    b.userData.home = b.position.clone()
    b.userData.rest = new T.Vector3(x, y, z)
    bones.push(b)
  }
  flex(k, mesh, bones, parts, initialize)
  mesh.bind(new T.Skeleton(bones))
  mesh.normalizeSkinWeights()
  group.add(mesh)
  const fittings = new T.Group()
  fittings.position.copy(bones[0].position).negate()
  bones[0].add(fittings)
  Object.assign(group.userData, { rig: mesh.skeleton, parts, fittings })
  return group
}
// Solve each grounded foot in rig space. The knee bends in its original
// anatomical plane while the pads stay level and the shoulders move.
const hipPos = new T.Vector3(),
  stepPos = new T.Vector3(),
  pole = new T.Vector3(),
  elbow = new T.Vector3()
const rest = new T.Vector3(),
  lower = new T.Vector3(),
  jointRotation = new T.Quaternion()
const upperRot = new T.Quaternion(),
  kneeRot = new T.Quaternion(),
  toeRot = new T.Quaternion()
const toeAxis = new T.Vector3(1, 0, 0)
const toePitch = new T.Quaternion()
function plant(bones, k, j, d, attack, dt) {
  const [root] = bones,
    hip = bones[j],
    knee = bones[j + 1],
    ankle = bones[j + 2]
  const origin = ankle.userData.rest
  hipPos.copy(hip.position).applyQuaternion(root.quaternion).add(root.position)
  const pad = d.keys[ankle.name]
  const weight = d.poseWeight
  // Project the authored path onto the actual movement direction. Keep a
  // staggered stance when crouched and blend back to rest as speed decays.
  const human = k === 5
  const stagger = human ? (origin.x > 0 ? -0.064 : 0.211) * d.duck : 0
  const advance = (pad[2] - stagger) * weight
  const air = d.air * (1 - d.special)
  const tuck = air * (human ? (origin.x > 0 ? 0.28 : 0.15) : 0.14 * origin.y)
  stepPos.set(
    origin.x + pad[0] * weight - advance * d.sideways * (human ? 0.64 : 0.86),
    origin.y + Math.max(0, pad[1]) * weight + tuck,
    origin.z + stagger + advance * d.forward + (human ? air * (origin.x > 0 ? -0.21 : 0.26) : 0),
  )
  if (human && d.duck) {
    // Tighten the stride as the pelvis drops. Keep each boot on its own
    // side of the pelvis when changing direction in a crouch.
    const side = Math.sign(origin.x)
    const blend = T.MathUtils.smoothstep(d.duck, 0.15, 0.89)
    stepPos.x += blend * side * Math.max(0, 0.208 - side * stepPos.x)
    stepPos.z -= blend * Math.max(0, stepPos.z - hipPos.z - 0.031)
  }
  if (k === 1 && hip.name.startsWith('front')) stepPos.z -= attack * 0.124
  const upper = knee.position.length(),
    shin = ankle.position.length()
  lower.subVectors(stepPos, hipPos)
  const distance = Math.max(Math.abs(upper - shin) + 0.001, Math.min(upper + shin - 0.001, lower.length()))
  lower.normalize()
  const along = (upper * upper + distance * distance - shin * shin) / (2 * distance)
  // Define a stable bend plane in the rest pose. Reproject onto the
  // current leg axis so strafe reversals don't flip the knee through the hip.
  if (!hip.userData.pole) {
    rest.addVectors(knee.position, ankle.position).normalize()
    const outward =
      k === 5
        ? new T.Vector3(0.23 * Math.sign(origin.x), 0, -1)
        : knee.position.clone().addScaledVector(rest, -knee.position.dot(rest)).normalize()
    hip.userData.pole = outward
  }
  const bend = hip.userData.pole
  pole.copy(bend).addScaledVector(lower, -bend.dot(lower)).normalize()
  elbow
    .copy(lower)
    .multiplyScalar(along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along)))
  lower.multiplyScalar(distance).sub(elbow)
  jointRotation.setFromUnitVectors(rest.copy(knee.position).normalize(), elbow.normalize())
  upperRot.copy(root.quaternion).invert().multiply(jointRotation)
  kneeRot.copy(jointRotation).invert()
  jointRotation.setFromUnitVectors(rest.copy(ankle.position).normalize(), lower.normalize())
  kneeRot.multiply(jointRotation)
  toeRot
    .copy(jointRotation)
    .invert()
    .multiply(toePitch.setFromAxisAngle(toeAxis, pad[3] * weight * d.forward))
  // The knee pole becomes unstable close to full extension. Keep a
  // continuous angular limit across frame rates during direction reversals.
  const blend = 1 - Math.exp(-dt * 46)
  for (const [bone, goal] of [
    [hip, upperRot],
    [knee, kneeRot],
    [ankle, toeRot],
  ]) {
    const angle = bone.quaternion.angleTo(goal)
    if (angle > 0.00001) bone.quaternion.slerp(goal, Math.min(blend, (dt * 24) / angle))
  }
}
export function pose(g, q, time, attack, dt) {
  const d = g.userData,
    bones = d.rig.bones,
    parts = d.parts
  const k = q.t ? q.k : 5
  const power = Math.sin((d.skill || 0) * Math.PI)
  const damp = (v, goal, rate) => T.MathUtils.damp(v ?? goal, goal, rate, dt)
  const air = (d.air = damp(d.air, +(!q.ground && !q.cling), 14))
  const duck = (d.duck = damp(d.duck, q.crouch || 0, 22))
  const speed = Math.min(q.cling ? Math.abs(q.vy || 0) : q.walk || 0, 7.3)
  const yaw = -(d.yaw ?? -q.yaw),
    sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const vx = q.vx || 0,
    vz = q.vz || 0,
    v = Math.hypot(vx, vz)
  const moving = (d.gait = damp(
    d.gait,
    T.MathUtils.smoothstep(speed, 0.06, (k === 5 ? 3.45 : 3.16) * (1 - 0.58 * duck)) *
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
  const turn = Math.sin(q.yaw - (d.previousYaw ?? q.yaw)) / Math.max(dt, 0.001)
  d.previousYaw = q.yaw
  d.lean = damp(d.lean, T.MathUtils.clamp(turn * 0.094, -0.45, 0.45), 9)
  d.drag = damp(d.drag, d.lean, 5)
  const lag = d.lean - d.drag
  d.pitch = damp(d.pitch, T.MathUtils.clamp(q.pitch || 0, -0.88, 0.88), 12)
  const { body, head } = parts
  body.position.copy(body.userData.home)
  const breath = Math.sin(time * [4.87, 2.46, 3.15, 3.88, 1.43, 2.03][k] + q.id)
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
    keys.head[1] * stride + 0.043 * Math.sin(time * 2.1 + q.id) * still - d.lean * 0.67,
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
    equip(g, q, dt)
    body.rotation.x +=
      still * (-0.034 - 0.528 * duck) +
      0.23 * d.pitch +
      stagger * 0.14 -
      0.17 * impulse +
      (d.recoil || 0) * 0.065
    head.rotation.x += still * 0.39 * duck
    for (const name of ['hem', 'mantle', 'crest']) {
      const r = keys[name]
      parts[name].rotation.set(r[0] * stride, r[1] * stride, r[2] * stride)
    }
    parts.crest.rotation.x += 0.074 * breath + 0.142 * d.compress
    parts.crest.rotation.y += 0.91 * d.drag
    parts.crest.rotation.z += lag * 0.413
    parts.hem.rotation.x += still * (0.044 * Math.sin(time * 3.12 - 0.83) - 0.74 * duck)
    parts.hem.rotation.y += d.drag * 0.49
    parts.hem.rotation.z += 0.16 * d.drag
    parts.mantle.rotation.x += still * (-0.043 * Math.sin(time * 3) + 0.216 * duck)
    parts.mantle.scale.y = 1 - 0.199 * duck
    parts.mantle.rotation.z += 0.049 * Math.sin(time * 2.2)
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
  for (let i = 0; i < 2; i++) {
    const lr = i ? 'r' : 'l',
      sign = i ? 1 : -1
    if (k === 0) {
      const stroke = d.side === i ? attack : 0
      parts['claw' + lr + '0'].rotation.set(
        0.526 * stroke + 0.072 * Math.sin(time * 4 + i) + keys['claw' + lr + '0'][0] * stride,
        -sign * (0.746 * stroke - 0.31 * power),
        0,
      )
      parts['claw' + lr + '1'].rotation.x = stroke * 0.416 + keys['claw' + lr + '1'][0] * stride
    }
    if (k === 3) {
      for (const name of ['wing', 'tip', 'train', 'palp', 'hook']) {
        const r = keys[name + lr]
        const resting = name === 'train' ? -0.472 : name === 'wing' ? -0.34 * sign : 0
        parts[name + lr].rotation.set(
          r[0] * stride + (name === 'train' ? resting * still : 0) + (name === 'hook' ? attack * 0.82 : 0),
          r[1] * stride + (name === 'wing' ? resting * still : 0),
          r[2] * stride,
        )
      }
      continue
    }
    for (const leg of ['front', 'rear']) {
      const hip = parts[leg + lr + '0']
      if (!hip) continue
      const j = bones.indexOf(hip)
      plant(bones, k, j, d, attack, dt)
    }
  }
}
