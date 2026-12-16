import * as T from '/three/build/three.module.min.js'
import library from './art/station.js'

// Each moving or static assembly shares one indexed mesh per level of detail.
// The raised door skins and their recessed backing share the same projection.
const meshes = new Map()
function decode(key) {
  if (meshes.has(key)) return meshes.get(key)
  const [count, packed] = library[key]
  const data = new DataView(Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)).buffer)
  const mesh = new T.BufferGeometry()
  const xyz = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const finish = new Uint8Array(count)
  const tint = new T.Color()
  for (let v = 0; v < count; v++) {
    const p = v * 11
    for (let i = 0; i < 3; i++) xyz[3 * v + i] = data.getInt16(p + i * 2, true) * 0.0001
    uv[v * 2] = 0.5 + xyz[3 * v] / 1.6
    uv[v * 2 + 1] = 0.5 + xyz[3 * v + 1] / 1.6
    tint.setRGB(
      data.getUint8(p + 6) / 255,
      data.getUint8(p + 7) / 255,
      data.getUint8(p + 8) / 255,
      T.SRGBColorSpace,
    )
    tint.multiplyScalar(1 - data.getUint8(p + 10) / 159).toArray(colors, 3 * v)
    finish[v] = data.getUint8(p + 9)
  }
  mesh.setAttribute('position', new T.BufferAttribute(xyz, 3))
  mesh.setAttribute('color', new T.BufferAttribute(colors, 3))
  mesh.setAttribute('uv', new T.BufferAttribute(uv, 2))
  mesh.setAttribute('finish', new T.BufferAttribute(finish, 1))
  const start = count * 11
  const indices = new Uint16Array((data.byteLength - start) / 2)
  for (let i = 0; i < indices.length; i++) indices[i] = data.getUint16(start + i * 2, true)
  mesh.setIndex(new T.BufferAttribute(indices, 1))
  mesh.computeVertexNormals()
  meshes.set(key, mesh)
  return mesh
}

export function fit(group, light, part, x, y, z, width = 1, height = 1, turn = 0, depth = 1) {
  const m = new T.Mesh(decode(part), light.hardware)
  m.position.set(x, y, z)
  m.scale.set(width, height, depth)
  m.rotation.y = turn
  m.name = 'station:' + part
  group.add(m)
  return m
}

// Resolve placements after the wall and hatch templates have been cloned.
// Hysteresis keeps the LOD stable around doorways when the camera bobs.
export function equipmentLOD(...groups) {
  const all = []
  for (const g of groups) {
    g.updateMatrixWorld(true)
    g.traverse((m) => {
      if (!m.name.startsWith('station:')) return
      const part = m.name.slice(8)
      all.push({
        m,
        center: new T.Vector3().setFromMatrixPosition(m.matrixWorld),
        near: decode(part),
        far: decode(part + 'Far'),
      })
    })
  }
  return (eye) => {
    for (const { m, center, near, far } of all) {
      const d = eye.distanceToSquared(center)
      m.visible = d < 60 * 60
      if (d > 21 * 21) m.geometry = far
      else if (d < 18 * 18) m.geometry = near
    }
  }
}
