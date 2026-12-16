import * as T from '/three/build/three.module.min.js'

const v = new T.Vector3(),
  rot = new T.Euler(),
  matrix = new T.Matrix4(),
  quat = new T.Quaternion(),
  shade = new T.Color()
const cube = new T.BoxGeometry(),
  octa = new T.OctahedronGeometry(),
  cyls = new Map()
export const surface = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.81, metalness: 0.13 })
const unlit = new T.MeshBasicMaterial({ vertexColors: true })
// Bake static details and their face colours into a single draw per material.
export class Parts {
  data = [[], []]
  add(geo, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, lit = false) {
    const out = this.data[+lit]
    const pos = geo.attributes.position,
      idx = geo.index
    matrix.compose(v.set(x, y, z), quat.setFromEuler(rot.set(rx, ry, rz)), new T.Vector3(w, h, d))
    shade.set(c)
    for (let i = 0; i < (idx ? idx.count : pos.count); i++) {
      v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(matrix)
      out.push(v.x, v.y, v.z, shade.r, shade.g, shade.b)
    }
  }
  box(...a) {
    this.add(cube, ...a)
  }
  gem(...a) {
    this.add(octa, ...a)
  }
  tube(c, x, y, z, rt, rb, h, n = 10, ry = 0, lit = false, rx = 0, rz = 0) {
    const key = [rt, rb, h, n].join()
    if (!cyls.has(key)) cyls.set(key, new T.CylinderGeometry(rt, rb, h, n))
    this.add(cyls.get(key), c, x, y, z, 1, 1, 1, rx, ry, rz, lit)
  }
  group() {
    const g = new T.Group()
    this.data.forEach((a, i) => {
      if (!a.length) return
      const geo = new T.BufferGeometry(),
        buf = new T.InterleavedBuffer(new Float32Array(a), 6)
      geo.setAttribute('position', new T.InterleavedBufferAttribute(buf, 3, 0))
      geo.setAttribute('color', new T.InterleavedBufferAttribute(buf, 3, 3))
      geo.computeVertexNormals()
      const uv = []
      for (let j = 0; j < buf.count; j++) {
        const p = geo.attributes.position,
          n = geo.attributes.normal
        const x = p.getX(j),
          y = p.getY(j),
          z = p.getZ(j)
        if (Math.abs(n.getY(j)) > 0.68) uv.push(x / 5, z / 5)
        else uv.push((Math.abs(n.getX(j)) > 0.64 ? z : x) / 5, y / 5)
      }
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      const mesh = new T.Mesh(geo, i ? unlit : surface)
      mesh.castShadow = mesh.receiveShadow = !i
      g.add(mesh)
    })
    return g
  }
}
export function ring(radius, c, width = 0.12, opacity = 1) {
  const g = new T.RingGeometry(radius - width, radius, 72)
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, transparent: true, opacity, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
export function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d'),
    gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, a] of [
    [0, 1],
    [0.18, 0.5],
    [0.43, 0.16],
    [1, 0],
  ])
    gradient.addColorStop(t, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
export function halo(texture, color, size, opacity = 0.66) {
  const m = new T.SpriteMaterial({
    color,
    map: texture,
    blending: T.AdditiveBlending,
    opacity,
    depthWrite: false,
  })
  const s = new T.Sprite(m)
  s.scale.setScalar(size)
  return s
}
