import * as T from '/three/build/three.module.min.js'
import { colors, count, data } from './art/lamp.js'
import { hitBox, ductHeight } from './world.js'
import { deckHit } from './layout.js'

// The lamp is part of the main casting. The two glass finishes double
// as emission masks. The empty socket tracks the centre of the front rim.
const bytes = new DataView(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer)
const palette = colors.map((c) => new T.Color(c))
export function fitLamp(cast, z) {
  const origin = new T.Vector3(-79, 33, z)
  const offset = cast.positions.length / 3
  for (let i = 0; i < count; i++) {
    const j = i * 10
    const x = bytes.getInt16(j, true) / 100,
      y = bytes.getInt16(j + 2, true) / 100,
      d = bytes.getInt16(j + 4, true) / 100
    const m = bytes.getUint8(j + 9)
    cast.positions.push(x + origin.x, y + origin.y, d + z)
    cast.normals.push(bytes.getInt8(j + 6) / 127, bytes.getInt8(j + 7) / 127, bytes.getInt8(j + 8) / 127)
    const c = palette[m >= 7 ? 5 : m]
    const ao = 0.68 + 0.32 * T.MathUtils.smoothstep(y, -25, 13)
    cast.colors.push(c.r * ao, c.g * ao, c.b * ao)
    cast.coating.push(m >= 7 ? m : 0)
  }
  for (let i = count * 10; i < bytes.byteLength; i += 2) cast.indices.push(offset + bytes.getUint16(i, true))
  const lamp = new T.Object3D()
  lamp.position.copy(origin)
  lamp.name = 'inspection light'
  lamp.visible = false
  return lamp
}

// The view model has its own near plane. When the player presses into
// cover keep the projected light and its near clip on this side of it.
export function constrainLight(map, eye, tip) {
  const x = tip.x - eye.x,
    y = tip.y - eye.y,
    z = tip.z - eye.z
  let entry = deckHit(map, eye.x, eye.y, eye.z, x, y, z)
  if (y < 0) entry = Math.min(entry, -eye.y / y)
  for (const group of [map.solids, map.sites, map.forts, map.vents]) {
    const h = group === map.vents ? eye.y - ductHeight : eye.y
    for (const box of group) entry = Math.min(entry, hitBox(eye.x, h, eye.z, x, y, z, box, 0.04))
  }
  const limit = Math.max(0, entry - 0.15 / Math.max(0.001, Math.hypot(x, y, z)))
  if (limit < 1) tip.lerp(eye, 1 - limit)
}
