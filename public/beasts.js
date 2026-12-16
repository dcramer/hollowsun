import { fitPad } from './footing.js'
import { groundAt } from './layout.js'
import { poseCore } from './posture.js'
import * as T from '/three/build/three.module.min.js'
import { sculpt } from './sculpt.js'
import data from './art/orbitalBodies.js'
import { characterMaterial } from './character.js'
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
const swingEuler = new T.Euler()
const swingRotation = new T.Quaternion()
// A pounce or wingbeat can overlap the fastest part of the strike.
// Bound their combined angular speed, including after a missed packet.
function followJoint(bone, dt, x, y, z) {
  swingRotation.setFromEuler(swingEuler.set(x, y, z))
  if (dt) bone.quaternion.rotateTowards(swingRotation, dt * 24)
  else bone.quaternion.copy(swingRotation)
}
const tilt = new T.Quaternion(),
  normal = new T.Vector3(),
  up = new T.Vector3(0, 1, 0)
function plant(bones, k, j, d, dt, deck, rootPosition) {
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
  const brace = d.action?.[ankle.name]
  if (brace) {
    stepPos.x += brace[0]
    stepPos.y += brace[1]
    stepPos.z += brace[2]
  }
  const planted = weight > 0.38 && pad[1] < 0.003 && !d.special && !brace
  const yaw = d.yaw || 0
  const slope = fitPad(deck, rootPosition, yaw, stepPos, ankle.userData, planted)
  toePitch.setFromAxisAngle(toeAxis, pad[3] * weight * d.forward)
  if (slope) {
    normal.set(-slope * Math.cos(yaw), 1, -slope * Math.sin(yaw)).normalize()
    toePitch.premultiply(tilt.setFromUnitVectors(up, normal))
  }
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
  toeRot.copy(jointRotation).invert().multiply(toePitch)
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
export function pose(g, q, time, attack, dt, map) {
  const d = g.userData,
    bones = d.rig.bones,
    parts = d.parts
  const k = q.t ? q.k : 5
  poseCore(d, q, time, attack, dt, map)
  const deck =
    map && q.ground && !q.cling && !q.dash && Math.abs(q.y - groundAt(map, q.x, q.z)) < 0.15 ? map : null
  const { keys, poseWeight: stride, breath, power, duck } = d
  const still = 1 - stride
  if (k === 5) {
    equip(g, q, dt)
    const lag = d.lean - d.drag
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
  }
  for (let i = 0; i < 2; i++) {
    const lr = i ? 'r' : 'l',
      sign = i ? 1 : -1
    if (k === 0) {
      for (const joint of ['claw' + lr + '0', 'claw' + lr + '1']) {
        const r = d.action?.[joint]
        const root = joint.endsWith('0')
        followJoint(
          parts[joint],
          dt,
          (r?.[0] || 0) + keys[joint][0] * stride + (root ? 0.072 * Math.sin(time * 4 + i) : 0),
          (r?.[1] || 0) + (root ? sign * 0.31 * power : 0),
          r?.[2] || 0,
        )
      }
    }
    if (k === 3) {
      for (const name of ['wing', 'tip', 'train', 'palp', 'hook']) {
        const r = keys[name + lr]
        const push = d.action?.[name + lr]
        const resting = name === 'train' ? -0.472 : name === 'wing' ? -0.34 * sign : 0
        followJoint(
          parts[name + lr],
          dt,
          r[0] * stride + (name === 'train' ? resting * still : 0) + (push?.[0] || 0),
          r[1] * stride + (name === 'wing' ? resting * still : 0) + (push?.[1] || 0),
          r[2] * stride + (push?.[2] || 0),
        )
      }
      continue
    }
    for (const leg of ['front', 'rear']) {
      const hip = parts[leg + lr + '0']
      if (!hip) continue
      const j = bones.indexOf(hip)
      plant(bones, k, j, d, dt, deck, g.position)
    }
  }
}
