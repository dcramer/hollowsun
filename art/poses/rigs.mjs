// Resolve the WebGL imports in Node so the Blender file gets the same
// vertex weights, hinge bones and equipment as the actual browser.
import { registerHooks } from 'node:module'
import { writeFileSync } from 'node:fs'
import * as T from 'three'
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith('/three/') ? import.meta.resolve('three') : specifier, context)
  },
})
T.TextureLoader.prototype.load = () => new T.Texture()
const { armor, pose } = await import('../../public/beasts.js')
const raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
const rigs = []
for (let i = 0; i < 6; i++) {
  const group = armor(+(i !== 5), i % 5)
  const { rig, parts, fittings } = group.userData
  const { geometry: g } = group.children[0]
  const a = g.attributes
  const bones = rig.bones.map((b) => [b.name, rig.bones.indexOf(b.parent), ...b.userData.rest.toArray()])
  const entry = {
    bones,
    xyz: raw(a.position.array),
    rgb: raw(a.color.array),
    indices: raw(g.index.array),
    skin: raw(a.skinIndex.array),
    weight: raw(a.skinWeight.array),
    extras: [],
  }
  if (i === 5) {
    pose(group, { t: 0, id: 0, k: 0, yaw: 0, pitch: 0, ground: true, walk: 0 }, 0, 0, 0)
    group.updateMatrixWorld(true)
    const undo = fittings.matrixWorld.clone().invert()
    fittings.traverse((o) => {
      if (!o.isMesh) return
      const geo = o.geometry.clone().applyMatrix4(undo.clone().multiply(o.matrixWorld))
      const tint = geo.attributes.tint ?? geo.attributes.color
      entry.extras.push({
        xyz: raw(geo.attributes.position.array),
        rgb: raw(tint.array),
        indices: raw(new Uint32Array(geo.index.array)),
      })
    })
  }
  rigs.push(entry)
}
writeFileSync(process.argv[2], JSON.stringify(rigs))
