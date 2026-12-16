import { runner } from './colony.js'
import { fit } from './interiors.js'
import { suit } from './suit.js'
import * as T from '/three/build/three.module.min.js'
import { fieldKit } from './knights.js'
import { body, growth } from './world.js'
import { Parts, halo } from './models.js'
import { progress } from './fieldworks.js'
import { sculpt, patina } from './sculpt.js'
import data from './art/strongholds.js'

const surfaces = [suit(true), patina('colonies', false)]
const geometry = new Map(),
  frames = new Map()
const position = new T.Vector3(),
  out = new T.Vector3()
const ease = T.MathUtils.smoothstep

export function model(key) {
  if (!geometry.has(key)) {
    const [count, , , , raw] = data[key]
    geometry.set(key, sculpt(count, raw))
  }
  return geometry.get(key)
}

// Two layers of temporary works. Posts or ribs come first. The hoist deck
// or membrane tracks the last finished course and retracts at handover.
function works(q) {
  const shell = new Parts(),
    rim = new Parts()
  const fence = q.kind === 'cover'
  const wide = fence ? 1.39 : q.r * 0.94,
    depth = data[q.kind + q.t][2] * 0.48
  if (q.t) {
    // A nest wraps the forming organ in a pair of hooked shells.
    // The two halves hinge away from the centre, then sink into the floor.
    const womb = new T.Group()
    for (const sign of [-1, 1]) {
      const hinge = new T.Group(),
        piece = new T.Mesh(model('gate1'), surfaces[1])
      piece.scale.set(wide * 0.625, 1 / 3.3, depth * 0.76)
      piece.position.set(0, 0, -sign * depth * 0.72)
      piece.rotation.y = sign === 1 ? 0 : Math.PI
      piece.castShadow = piece.receiveShadow = true
      hinge.position.z = sign * depth
      hinge.add(piece)
      womb.add(hinge)
    }
    return womb
  } else {
    const iron = 0x273443,
      bronze = 0xeb5c28
    for (const s of [-1, 1]) {
      const z = depth * s
      for (let i = -1; i <= 1; i++) {
        const x = wide * i
        shell.tube(iron, x, 0.505, z, 0.028, 0.043, 1, 10)
        for (let j = 0; j < 4; j++) shell.tube(bronze, x, 0.08 + 0.3 * j, z, 0.061, 0.056, 0.041, 10)
        for (let j of [-1, 1]) {
          if (j === 1) rim.tube(iron, x, -0.075, z, 0.062, 0.041, 0.316, 10)
          rim.tube(bronze, x, 0.087 * j, z, 0.067, 0.066, 0.031, 10)
          if (j === 1) shell.tube(bronze, x, 0.04, z, 0.049, 0.092, 0.083, 12)
        }
        rim.box(bronze, x, 0, z, 0.11, 0.16, 0.13)
        rim.box(0xf7b86c, x, 0.042, z * 1.018, 0.052, 0.022, 0.15, 0, 0, 0, true)
      }
      for (let j of [-1, 1]) {
        const angle = Math.atan2(0.57, wide) * s * j
        shell.box(
          0x71818c,
          j * wide * 0.5,
          0.448,
          z,
          0.046,
          Math.hypot(0.57, wide),
          0.043,
          0,
          0,
          angle - Math.PI / 2,
        )
        shell.box(iron, j * wide, 0.42, 0, 0.055, 0.041, depth * 2)
      }
      for (let j = 0; j < 3; j++) {
        shell.box(iron, 0, 0.14 + 0.32 * j, z, wide * 2, 0.046, 0.051)
        for (let k = -6; k <= 6; k++) {
          shell.gem(bronze, (wide * k) / 6, 0.14 + 0.32 * j, z * 1.022, 0.02, 0.021, 0.033)
        }
      }
      rim.box(iron, 0, 0, z, wide * 2 + 0.12, 0.112, 0.074)
      rim.box(bronze, 0, -0.035, z, wide * 2 + 0.11, 0.018, 0.081)
      rim.box(iron, wide * s, 0, 0, 0.085, 0.091, depth * 2)
    }
    for (let j = -3; j <= 3; j++)
      rim.box(j % 2 ? 0x4c6472 : iron, 0, -0.057, depth * j * 0.272, wide * 2, 0.067, depth * 0.253)
  }
  const g = new T.Group()
  g.add(shell.group(), rim.group())
  return g
}

// Slits in the rotating hood align with the moving pool in the room shader.
const brass = 0x506373
let hood
function furnace() {
  if (!hood) {
    const b = new Parts()
    b.tube(0x544439, 0, -0.19, 0, 0.255, 0.19, 0.189, 28)
    b.tube(0xfaba6d, 0, 0, 0, 0.164, 0.173, 0.274, 20, 0, true)
    for (let i = 0; i < 14; i++) {
      const a = ((i + 0.5) * Math.PI) / 7
      b.box(brass, Math.sin(a) * 0.21, 0, Math.cos(a) * 0.21, 0.031, 0.382, 0.039, 0, a)
    }
    for (const y of [-0.147, 0.147]) b.tube(brass, 0, y, 0, 0.233, 0.233, 0.044, 32)
    b.tube(0x45372e, 0, 0.211, 0, 0.082, 0.245, 0.097, 28)
    b.tube(brass, 0, 0.294, 0, 0.021, 0.059, 0.168, 12)
    hood = b.group()
  }
  const shell = hood.clone()
  shell.position.y = 2.94
  return shell
}

// Reuse the organic construction shells. Keep their size tied to the
// vulnerable body until the server confirms that the new form fits.
export function molt(actor, q) {
  const d = actor.userData
  if (!q.morph) {
    if (d.cyst) d.cyst.visible = false
    return
  }
  if (!d.cyst) {
    d.cyst = works({ kind: 'gate', r: 1 / 0.94, t: 1 })
    actor.add(d.cyst)
  }
  const shell = d.cyst
  shell.visible = true
  const { hit, h } = body[q.k]
  const elapsed = growth[q.form] - q.morph
  const close = ease(Math.min(elapsed, q.morph), 0, 0.36)
  const beat = Math.sin(10 * elapsed) ** 8
  const girth = hit * (1.05 + 0.06 * beat)
  shell.scale.set(girth, h * (0.36 + 0.78 * close - 0.026 * beat), girth)
  shell.children[0].rotation.x = 0.53 - 0.72 * close
  shell.children[1].rotation.x = -shell.children[0].rotation.x
  actor.children[0].visible = close < 0.73
}

// A rack facing the home spawn carries full-scale field models. Stow the
// equipment during construction and leave an empty cradle on a supply cut.
let display
function quartermaster() {
  if (display) return display.clone()
  const p = new Parts(),
    gold = 0xf57531,
    steel = 0x324154
  for (const side of [-1, 1]) {
    const x = side * 0.59
    p.tube(steel, x, 0.91, -0.83, 0.046, 0.067, 1.58)
    for (const y of [0.19, 0.51, 1.26, 1.67]) p.tube(gold, x, y, -0.83, 0.074, 0.074, 0.044)
    p.box(gold, x, 1.724, -0.83, 0.094, 0.12, 0.094)
    p.box(steel, x, 0.25, -0.71, 0.133, 0.11, 0.73)
  }
  for (const y of [0.5, 1.26]) {
    p.box(steel, 0, y, -0.82, 1.22, 0.103, 0.134)
    p.box(gold, 0, y, -0.892, 1.21, 0.023, 0.02)
    for (const x of [-0.39, 0, 0.39]) p.box(gold, x, y, -0.96, 0.156, 0.058, 0.2)
  }
  display = p.group()
  const items = new T.Group()
  for (let i = 0; i < 3; i++) {
    const item = fieldKit(i)
    item.rotation.set(Math.PI / 2, 0, Math.PI / 2)
    item.position.set((i - 1) * 0.39, 0.85, -1.008)
    items.add(item)
  }
  display.add(items)
  return display.clone()
}

export function structure(q, glow, light) {
  if (q.kind === 'runner') return runner(q, light)
  const g = new T.Group(),
    key = q.kind + q.t
  const full = model(key)
  const mesh = new T.Mesh(q.build ? full.clone() : full, surfaces[q.t])
  mesh.receiveShadow = mesh.castShadow = true
  const [, h, depth, limits] = data[key]
  const socket = halo(glow, q.t ? 0xe14824 : 0x93e4ff, Math.min(h * 0.328, 0.895), 0.24)
  socket.position.set(
    0,
    h *
      ({ well: 0.64, core: q.t ? 0.71 : 0.421, tap: 0.48, sentry: 0.61, gate: q.t ? 0.39 : 0.68 }[q.kind] ||
        0.62),
    depth * 0.368,
  )
  const root = new T.Group()
  root.add(mesh, socket)
  // The faces between the six hydraulic jacks are service doors.
  if (key === 'core0' && light) {
    for (let j = 0; j < 6; j++) {
      const angle = ((j + 0.5) * Math.PI) / 3
      const x = Math.sin(angle),
        z = Math.cos(angle)
      fit(
        root,
        light,
        ['relay', 'access', 'manifold'][j % 3],
        x * 2.549,
        1.874,
        z * 2.549,
        j % 3 === 2 ? 0.48 : 0.563,
        j % 3 === 2 ? 0.49 : 0.754,
        angle,
        0.654,
      )
    }
  }
  const rack = key === 'well0' ? quartermaster() : null
  const displayItems = rack?.children.at(-1)
  if (rack) {
    root.add(rack)
    // Mount on the completed rack so this disappears during construction.
    if (light) fit(rack, light, 'relay', 0, 1.161, 0.718, 0.736, 0.691, 0, 0.521)
  }
  const lantern = !q.t && q.kind === 'tap' ? furnace() : null
  if (lantern) {
    socket.position.set(0, 2.94, 0)
    socket.scale.setScalar(1.51)
    socket.material.color.set(0xffab53)
    g.add(lantern)
  }
  g.add(root)
  g.position.set(q.x, 0, q.z)
  g.rotation.y = q.kind === 'cover' ? (q.turn ? Math.PI / 2 : 0) : q.t ? -Math.PI / 2 : Math.PI / 2
  let temporary,
    course = -1,
    lastSpark = 0
  if (q.build) {
    if (!frames.has(key)) frames.set(key, works(q))
    temporary = frames.get(key).clone()
    g.add(temporary)
  }
  g.userData.release = () => {
    if (mesh.geometry !== full) mesh.geometry.dispose()
    socket.material.dispose()
  }
  g.userData.update = (b, time, dt, fx, fault, matchTime = time) => {
    const active = !b.offline && !b.build && !fault
    if (rack) {
      rack.visible = !b.build
      displayItems.visible = active
    }
    const pulse = Math.sin(time * 2.56 + q.id)
    socket.visible = active && q.kind !== 'cover'
    socket.material.opacity = 0.19 + pulse * 0.042
    if (lantern) {
      lantern.visible = !b.build
      lantern.children[1].visible = active
      if (active) lantern.rotation.y = Math.PI / 2 - matchTime * 0.24
    }
    if (q.t && q.kind !== 'cover') {
      // One heartbeat expands the sac, a slower contraction follows.
      const cycle = (time * (0.53 + 0.14 * (q.id % 3)) + q.id * 0.619) % 1
      const systole = Math.sin(Math.min(1, cycle * 3) * Math.PI) ** 2
      const diastole = Math.sin(Math.max(0, (cycle - 0.34) / 0.66) * Math.PI) ** 2
      const beat = (systole - 0.51 * diastole) * (active ? 1 : 0)
      root.scale.x = 1 + 0.012 * beat
      root.scale.z = 1 + 0.021 * beat
      root.scale.y = 1 - 0.009 * beat
      socket.material.opacity += 0.11 * systole
    }
    if (b.kind === 'sentry' && active && Number.isFinite(b.bearing)) {
      const angle = b.bearing - g.rotation.y
      g.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 9))
    }
    if (!temporary) return
    if (!b.build) {
      g.remove(temporary)
      temporary = null
      mesh.geometry.dispose()
      mesh.geometry = full
      return
    }
    const p = progress(b)
    const band = T.MathUtils.clamp(Math.ceil((96 * b.h) / h) - 1, 0, 95)
    if (band !== course) {
      mesh.geometry.setDrawRange(0, limits[band])
      course = band
    }
    const [legs, cap] = temporary.children
    const rise = ease(p, 0.035, 0.28),
      depart = ease(p, 0.74, 0.985)
    if (q.t) {
      const open = ease(p, 0.37, 0.96),
        sink = ease(p, 0.59, 0.994)
      temporary.scale.y = b.h * (1 + 0.022 * pulse) * (1 - sink * 0.966)
      temporary.scale.x = 1 + 0.021 * pulse
      legs.rotation.x = -0.19 + 0.89 * open
      cap.rotation.x = -legs.rotation.x
    } else {
      legs.scale.y = b.h * (0.9 + 0.24 * rise) * (1 - depart * 0.95)
      cap.position.y = b.h - 0.052
      cap.scale.y = (1 - ease(p, 0.9, 1)) * Math.min(b.h * 1.7, 1)
      cap.scale.x = cap.scale.z = 1 - 0.45 * depart
    }
    if (!fx || time < lastSpark) return
    lastSpark = time + 0.107
    const a = time * 3.6 + q.id
    position.set(Math.sin(a) * q.r * 0.94, b.h + 0.021, depth * 0.49 * (Math.cos(a) > 0 ? 1 : -1))
    position.applyQuaternion(g.quaternion).add(g.position)
    out.set(0.26 * Math.cos(a), 0.86, 0.24 * Math.sin(a))
    if (b.t) {
      for (let j = 0; j < 3; j++) {
        out.y = 1.3 + Math.random() * 1.79
        fx.fragment(position, out, j ? 0xaf451c : 0xff9144, 0.012, 0.016, 0.43)
      }
    } else fx.impact(position, out, 'metal', true)
  }
  return g
}
