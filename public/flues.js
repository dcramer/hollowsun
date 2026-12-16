import { fit } from './interiors.js'
import * as T from '/three/build/three.module.min.js'
import { Parts } from './models.js'
import { sill, ductHeight, throat } from './world.js'

const radius = throat / 2
function flue(length, light) {
  const shell = new Parts(),
    ribs = new Parts(),
    iron = 0x28394d,
    silver = 0x95a4b0
  shell.box(0xbac1bc, 0, sill * 0.5, 0, throat, sill, length)
  shell.box(0xacb6b9, 0, (ductHeight + 13) / 2, 0, throat, 13 - ductHeight, length)
  const y = (sill + ductHeight) * 0.5
  for (const s of [-1, 1]) {
    shell.box(iron, s * radius, y, 0, 0.034, ductHeight - sill, length)
    ribs.box(iron, 0, y + 0.57 * s, 0, throat, 0.026, length)
    for (const side of [-1, 1]) {
      ribs.box(silver, s * (radius + 0.077), y, length * 0.5 * side, 0.159, 1.52, 0.344)
      ribs.box(silver, 0, y + 0.656 * s, length * 0.5 * side, throat, 0.156, 0.344)
      ribs.box(iron, s * 0.467, y - 0.658, length * 0.5 * side, 0.191, 0.152, 0.429)
      for (let j = 0; j < 5; j++)
        ribs.box(
          0xb3491e,
          (j - 2) * 0.245,
          y + 0.67,
          (length * 0.5 + 0.184) * side,
          0.136,
          0.106,
          0.07,
          0,
          0,
          -0.5,
        )
    }
  }
  for (let i = 0; i < 9; i++) {
    const z = ((i - 4) * length) / 9
    for (const s of [-1, 1]) {
      ribs.box(silver, s * (radius - 0.031), y, z, 0.07, 1.084, 0.064)
      ribs.box(0x465260, 0, y + s * 0.531, z, throat, 0.057, 0.064)
    }
  }
  // Fixed conduit on the top returns, never crossing the crawl opening.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = side * (radius - 0.087 - 0.088 * i)
      ribs.tube(i ? iron : 0xa45921, x, y + 0.469, 0, 0.039, 0.039, length, 10, 0, false, Math.PI / 2)
    }
    for (let j = 0; j < 15; j++) {
      const z = length * ((j + 0.5) / 15 - 0.5)
      ribs.box(iron, side * 0.536, y - 0.526, z, 0.251, 0.037, length * 0.046)
      ribs.box(silver, side * 0.536, y - 0.503, z, 0.204, 0.016, 0.032)
    }
  }
  for (const dir of [-1, 1])
    for (let j = 0; j < 6; j++)
      ribs.box(iron, 0, 2.21 + j * 0.147, dir * (length * 0.5 + 0.027), 1.192, 0.085, 0.112)
  const trim = light.dress(ribs.group())
  for (const dir of [-1, 1]) {
    // Access plates attach below the sill. No luminous marker at the entrance.
    fit(
      trim,
      light,
      'access',
      0,
      1.168,
      dir * (length * 0.5 + 0.004),
      0.812,
      1.059,
      dir > 0 ? 0 : Math.PI,
      0.58,
    )
  }
  return { core: light.dress(shell.group()), trim }
}
export function flues(scene, map, light) {
  const variants = new Map(),
    all = []
  for (const v of map.vents) {
    const length = v.axis ? v.d : v.w
    if (!variants.has(length)) variants.set(length, flue(length, light))
    const proto = variants.get(length)
    const core = proto.core.clone(),
      trim = proto.trim.clone()
    for (const group of [core, trim]) {
      group.position.set(v.x, 0, v.z)
      group.rotation.y = v.axis ? 0 : Math.PI / 2
      scene.add(group)
    }
    all.push({ core, trim })
  }
  return (eye, comm) => {
    for (const { core, trim } of all) {
      core.visible = !comm
      trim.visible = !comm && eye.distanceToSquared(core.position) < 27 * 27
    }
  }
}
