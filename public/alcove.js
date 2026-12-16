import * as T from '/three/build/three.module.min.js'
import { Parts } from './models.js'
import { texturesReady } from './assets.js'

// A triptych in a shared stone frame. Positions and the piece's UVs remain
// local to the bay, even on short walls and around inside corners.
const smooth = T.MathUtils.smoothstep
function relief(texture, light) {
  const nx = 132,
    ny = 136,
    geo = new T.PlaneGeometry(7.2, 7.08, nx, ny)
  const mesh = new T.Mesh(geo, light.relief)
  mesh.position.y = 4.11
  const { position, uv } = geo.attributes
  const form = new Float32Array(position.count)
  for (let i = 0; i < form.length; i++) {
    const x = uv.getX(i) * 3,
      y = uv.getY(i)
    const dx = ((x % 1) - 0.5) * 2
    const dome = (radius, height, at) =>
      Math.sqrt(Math.max(0, 1 - (dx / radius) ** 2 - ((y - at) / height) ** 2))
    const hood = dome(0.36, 0.087, 0.74)
    const shoulders = dome(0.692, 0.166, 0.618)
    const robe = dome(0.65, 0.465, 0.347)
    const folds = Math.sin(dx * 19 + Math.sin(y * 7)) * 0.015
    const arch = smooth(Math.abs(dx), 0.76, 0.96)
    const rim = 1 - smooth(Math.min(y, 1 - y), 0, 0.041)
    form[i] =
      0.01 +
      Math.max(arch * 0.096, rim * 0.089, 0.241 * hood, 0.166 * shoulders, (0.167 + folds) * robe) *
        smooth(y, 0, 0.11)
  }
  // Sample the carved surface at mesh resolution, preserving the larger
  // anatomical volumes above. A raking lantern now grazes individual folds.
  function carve() {
    const canvas = document.createElement('canvas')
    canvas.width = nx + 1
    canvas.height = ny + 1
    const ctx = canvas.getContext('2d')
    ctx.drawImage(texture.image, 0, 0, nx + 1, ny + 1)
    const { data } = ctx.getImageData(0, 0, nx + 1, ny + 1)
    for (let i = 0; i < form.length; i++) position.setZ(i, form[i] + 0.102 * (data[4 * i + 1] / 255) ** 0.84)
    position.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  if (texture.image) carve()
  else texturesReady().then(carve, () => {})
  return mesh
}
const ash = 0x817669,
  lead = 0x49413a,
  lime = 0x998974
export function shrine(texture, light, arch) {
  const b = new Parts()
  const base = new T.CylinderGeometry(1, 0.94, 1, 32)
  const mould = new T.TorusGeometry(1, 0.119, 7, 24)
  for (let j = 0; j <= 3; j++) {
    const x = (j - 1.5) * 2.4
    b.tube(lead, x, 4.11, 0.035, 0.149, 0.177, 7.22, 14)
    for (let i = -1; i <= 1; i++) {
      const xx = x + i * 0.108,
        z = i ? 0.115 : 0.19
      b.tube(i ? ash : lime, xx, 3.31, z, 0.052, 0.063, 5.52, 12)
      for (const y of [0.73, 0.802, 1.31, 3.55, 5.84, 5.98]) {
        b.tube(ash, xx, y, z, 0.081, 0.092, 0.056, 12)
        b.add(mould, lime, xx, y + 0.037, z, 0.083, 0.083, 0.083, Math.PI / 2)
      }
    }
    for (const [y, r, t] of [
      [0.668, 0.23, 0.19],
      [0.918, 0.19, 0.17],
      [5.901, 0.211, 0.097],
      [6.07, 0.246, 0.195],
      [6.255, 0.284, 0.09],
      [7.48, 0.224, 0.3],
    ]) {
      b.tube(ash, x, y, 0.051, r, r * 0.82, t, 12)
      b.add(mould, lime, x, y + t / 2, 0.051, r, r, r, Math.PI / 2)
    }
    // Paired curling leaves under the springing of the arch.
    for (const side of [-1, 1])
      for (let u = 0; u < 3; u++) {
        b.gem(
          u === 1 ? lime : ash,
          x + side * (0.079 + u * 0.047),
          6.07 + u * 0.057,
          0.22 - u * 0.029,
          0.053,
          0.145,
          0.069,
          0,
          0,
          -side * (0.11 + 0.17 * u),
        )
      }
  }
  for (const x of [-2.4, 0, 2.4]) {
    for (const [r, dr, z, c] of [
      [0.929, 0.042, 0.18, lime],
      [0.984, 0.075, 0.119, lead],
      [1.064, 0.037, 0.177, ash],
      [1.122, 0.11, 0.098, ash],
    ])
      b.add(arch(r, 6.24, r * 1.12, dr, 0.137, 20), c, x, 0, z, 1, 1, 1)
    for (const sign of [-1, 1])
      for (let j = 1; j < 8; j++) {
        const a = (j * Math.PI) / 24
        b.gem(
          ash,
          x + sign * 1.034 * (2 * Math.cos(a) - 1),
          6.24 + 1.32 * Math.sin(a),
          0.204,
          0.052,
          0.058,
          0.047,
        )
      }
    b.add(base, lead, x, 0.626, 0, 0.91, 0.263, 0.277)
    b.add(base, ash, x, 0.733, 0, 0.964, 0.128, 0.305)
  }
  const g = light.dress(b.group())
  g.add(relief(texture, light))
  return g
}

// Raised letters anchored to the pier. Bake once per inscription, then
// shade the bronze with the same material as the other architectural trim.
export function tablet(light, name) {
  const b = new Parts()
  b.box(lead, 0, 0, 0, 1.4, 0.392, 0.118)
  b.box(0x322822, 0, 0, 0.04, 1.32, 0.314, 0.048)
  for (const side of [-1, 1]) {
    b.box(0x866741, 0, 0.163 * side, 0.067, 1.397, 0.031, 0.054)
    b.box(0xc9ab70, 0, 0.137 * side, 0.071, 1.28, 0.007, 0.008)
    b.gem(0x84683c, side * 0.697, 0, 0.012, 0.129, 0.211, 0.116)
    b.gem(0xd4ad71, side * 0.679, 0, 0.098, 0.027, 0.034, 0.025)
  }
  const w = 170,
    h = 30
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.font = '24px Cinzel, serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = ctx.strokeStyle = 'white'
  ctx.lineWidth = 0.78
  ctx.strokeText(name, w * 0.5, 24, w - 6)
  ctx.fillText(name, w * 0.5, 24, w - 6)
  const pixels = ctx.getImageData(0, 0, w, h).data
  const relief = new T.PlaneGeometry(1.272, 0.228, w - 1, h - 1)
  const pos = relief.attributes.position
  const color = new T.Color(),
    tint = new Float32Array(w * h * 3)
  const ground = new T.Color(0x392e27),
    leaf = new T.Color(0xf4d396)
  for (let j = 0; j < w * h; j++) {
    const strength = pixels[4 * j + 3] / 255
    pos.setZ(j, 0.067 + 0.007 * strength)
    color.lerpColors(ground, leaf, strength).toArray(tint, j * 3)
  }
  relief.setAttribute('color', new T.BufferAttribute(tint, 3))
  relief.computeVertexNormals()
  const tablet = b.group()
  tablet.add(new T.Mesh(relief, tablet.children[0].material))
  return light.dress(tablet)
}
