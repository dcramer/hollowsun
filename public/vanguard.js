import * as T from '/three/build/three.module.min.js'
import { arms } from './armory.js'

// Coordinates on the original low-carry sculpt. The mirrored model's right
// elbow is forward and lifted slightly higher than its left.
const shoulders = [new T.Vector3(0.204, 1.437, -0.046), new T.Vector3(-0.202, 1.427, -0.019)]
const elbows = [new T.Vector3(0.299, 1.263, -0.146), new T.Vector3(-0.303, 1.195, -0.041)]
// Weights for the sleeves and shoulder cups are baked into the mesh.
export function upperBody(bones, parts) {
  for (const [i, at] of shoulders.entries()) {
    const b = new T.Bone()
    b.name = 'shoulder' + i
    parts[b.name] = b
    b.userData.rest = at
    b.position.subVectors(at, parts.body.userData.rest)
    b.userData.home = b.position.clone()
    parts.body.add(b)
    bones.push(b)
  }
}
let pieces
export function gauntlets(group, material) {
  if (!pieces) {
    const { left, right, sleeve } = arms(material, true)
    pieces = [right, left, sleeve, sleeve]
    for (const m of pieces) m.geometry.setAttribute('color', m.geometry.getAttribute('tint'))
  }
  const models = pieces.map((m) => m.clone())
  group.add(...models)
  return models
}

const from = new T.Vector3(),
  to = new T.Vector3(),
  joint = new T.Vector3()
const zAxis = new T.Vector3(0, 0, 1)
export function carry(d, hands, gun, remove, reach) {
  hands.updateMatrix()
  gun.updateMatrix()
  for (let i = 0; i < 2; i++) {
    const b = d.parts['shoulder' + i]
    const glove = d.gloves[i],
      sleeve = d.gloves[i + 2]
    const { grip, ammo } = gun.userData
    // The off hand breaks contact, follows the magazine and returns.
    if (i)
      glove.position.set(
        -17 - 56 * remove,
        -49 - 65 * reach - 248 * remove,
        grip + (ammo - grip) * reach + 69 * remove,
      )
    else glove.position.set(19, -73, 30)
    glove.position.applyMatrix4(gun.matrix).applyMatrix4(hands.matrix)
    glove.rotation.set(i ? 0.12 + reach * 1.24 : 0.3, 0, i ? -0.255 - reach : 0)
    glove.quaternion.premultiply(hands.quaternion)
    glove.scale.setScalar(0.00121)
    from.subVectors(elbows[i], shoulders[i])
    to.copy(from)
    to.z -= (i ? 0.156 : 0.019) * d.aim
    to.x += (i ? -0.039 : 0.054) * d.aim
    to.y -= 0.025 * d.aim + 0.043 * reach
    to.z -= 0.032 * reach
    b.quaternion.setFromUnitVectors(from.normalize(), to.normalize())
    joint.subVectors(elbows[i], shoulders[i]).applyQuaternion(b.quaternion).add(shoulders[i])
    sleeve.position.copy(glove.position)
    sleeve.position.x += i ? -0.035 : 0.035
    sleeve.position.y -= 0.017
    to.subVectors(joint, sleeve.position)
    sleeve.scale.set(0.00104, 0.00104, to.length() / 306)
    sleeve.quaternion.setFromUnitVectors(zAxis, to.normalize())
  }
}
