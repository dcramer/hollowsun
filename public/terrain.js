import { exhaust, motes } from './atmosphere.js'
import { colonies } from './colony.js'
import { fit, equipmentLOD } from './interiors.js'
import { glassAt } from './gallery.js'
import { causeways } from './causeways.js'
import { recess } from './scouting.js'
import { eclipse } from './sun.js'
import { swing } from './pendulums.js'
import * as T from '/three/build/three.module.min.js'
import { Parts, halo } from './models.js'
import {
  district,
  frame,
  rail,
  rim,
  orange,
  port,
  wallBay,
  hatch,
  lock,
  container,
  pendant,
  machinery,
} from './station.js'
import { flues } from './flues.js'
import { behindWall } from './world.js'
import { lighting } from './lighting.js'
export function terrain(scene, map, tex, software) {
  const sun = new T.DirectionalLight(0xdceeff, 0)
  sun.castShadow = true
  const size = software ? 768 : 2048
  sun.shadow.mapSize.set(size, size)
  Object.assign(sun.shadow.camera, { left: -8, right: 8, bottom: -8, top: 8, near: 0.03, far: 29 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.026
  sun.shadow.bias = -0.00021
  scene.add(sun.target)
  const light = (scene.userData.light = lighting(map, tex, sun)),
    { w, d, s } = map
  const colony = colonies(scene, map, light.uniforms, software)
  const ceiling = new T.Group(),
    details = new T.Group(),
    plan = new T.Shape(map.contours[0].map(([x, z]) => new T.Vector2(x, -z)))
  for (const hole of map.contours.slice(1))
    plan.holes.push(new T.Path(hole.map(([x, z]) => new T.Vector2(x, -z))))
  const floor = new T.Mesh(new T.ShapeGeometry(plan), light.deck)
  floor.rotation.x = -Math.PI / 2
  scene.add(floor, ceiling, details)
  sun.position.set(-18, 40, -17)
  scene.add(sun)
  let seed = 257
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const solid = map.walls.filter((o) => o.kind === 'wall'),
    close = [],
    gates = []
  const window = port(tex, light),
    gallery = port(tex, light, true),
    bays = new Map()
  function place(object, x, y, z, turn = 0, scale = 1, parent = ceiling, near = 0) {
    const m = object.clone()
    m.position.set(x, y, z)
    m.rotation.y = turn
    m.scale.setScalar(scale)
    parent.add(m)
    if (object === window) light.window(x, z, turn, scale, glassAt(x, z), y)
    if (object === gallery) light.gallery(x, z, turn, glassAt(x, z))
    if (near) close.push({ m, near, radius: object === window || object === gallery ? 5 : 8 })
    return m
  }
  const masonry = new Parts(),
    trim = new Parts(),
    roof = new Parts()
  function lineBay(X, Z, turn, width, ad = false) {
    colony.attach(X, Z, turn, width)
    const n = district(X, Z)
    const variant = Math.abs(Math.floor(X * 0.3 + Z * 0.17)) % 4
    const key = n + (ad ? 40 : variant * 10)
    if (!bays.has(key)) bays.set(key, wallBay(light, n, ad, variant))
    place(bays.get(key), X, 0, Z, turn, 1, ceiling, 58).scale.x = width / 6.86
  }
  function face(X, Z, turn, width, outside, j) {
    if (width < 3.24) {
      if (width > 1) fit(ceiling, light, 'trunk', X, 2, Z, Math.min(1.4, width), 1.08, turn)
      return
    }
    const n = district(X, Z),
      shadow = recess(map, { x: X, z: Z }) > 0.53
    const scale = Math.min(1.238, width / 7.124)
    const arch = width > 5.69 && !shadow
    if (
      arch &&
      ((outside && (Math.abs(Z) > 45 || Math.abs(X) > 81 || j % 3 === 1)) || (!outside && n === 0 && j === 1))
    ) {
      place(window, X, 0, Z, turn, scale, ceiling, 62)
      return
    }
    const ad = width > 5 && !shadow && rand() < 0.116
    lineBay(X, Z, turn, width, ad)
    if (arch && width > 6.42 && rand() < 0.52) {
      place(gallery, X, 0, Z, turn, 1, ceiling, 61)
    } else if (!shadow && rand() < 0.43) {
      const x = X + Math.sin(turn) * 0.9,
        z = Z + Math.cos(turn) * 0.9
      trim.box(
        n === 2 ? 0x94e9a2 : 0xb7dfff,
        X + Math.sin(turn) * 0.5,
        3.875,
        Z + Math.cos(turn) * 0.5,
        width * 0.533,
        0.084,
        0.066,
        0,
        turn,
        0,
        true,
      )
      light.strip(x, 3.69, z, n === 2 ? 0xb4ffa6 : 0x9ecfff, 4.34, 2.91, turn, width * 0.228, 0.773)
      light.fill(x, z, n === 2 ? '#9dec76' : '#99cfed', 6, 6, 0.64, 3.875, Math.sin(turn), Math.cos(turn))
    }
  }
  for (const wall of solid) {
    const { x, z, w: a, d: b } = wall
    const turn = wall.ux === undefined ? 0 : -Math.atan2(wall.uz, wall.ux)
    masonry.box(rim, x, 6.5, z, a, 13, b, 0, turn)
    trim.box(rail, x, 0.164, z, a + 0.134, 0.328, b + 0.134, 0, turn)
    trim.box(frame, x, 5.9, z, a + 0.173, 0.41, b + 0.173, 0, turn)
    trim.box(rail, x, 12.46, z, a + 0.832, 1.024, b + 0.832, 0, turn)
    if (wall.ux !== undefined) {
      if (wall.span >= 0) continue
      const count = Math.max(1, Math.floor(a / 6.416))
      for (let j = 0; j < count; j++) {
        const u = a * ((j + 0.5) / count - 0.5),
          v = b / 2 + 0.035
        face(x + u * wall.ux - v * wall.uz, z + u * wall.uz + v * wall.ux, turn, a / count, wall.outer, j)
        if (!wall.outer)
          lineBay(x + u * wall.ux + v * wall.uz, z + u * wall.uz - v * wall.ux, turn + Math.PI, a / count)
      }
      if (!wall.outer)
        for (const dir of [-1, 1])
          fit(
            ceiling,
            light,
            'trunk',
            x + dir * (a / 2 + 0.047) * wall.ux,
            2.402,
            z + dir * (a / 2 + 0.047) * wall.uz,
            1.42,
            1.299,
            turn + (dir * Math.PI) / 2,
          )
    } else {
      // A short pier between two openings is still part of the same wall.
      const axis = wall.axis ?? a > b,
        span = axis ? a : b
      const count = Math.max(1, Math.floor(span / 6.312))
      if (wall.axis === undefined && Math.min(a, b) > 1.5) {
        for (const dir of [-1, 1]) {
          const X = x + (axis ? dir * (a / 2 + 0.04) : 0),
            Z = z + (axis ? 0 : dir * (b / 2 + 0.04))
          const angle = axis ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI
          const width = Math.min(a, b)
          fit(
            ceiling,
            light,
            width < 2.4 ? 'trunk' : 'manifold',
            X,
            2.105,
            Z,
            width < 2.4 ? 1.62 : width * 0.444,
            1.194,
            angle,
          )
          fit(ceiling, light, 'intake', X, 4.695, Z, width * 0.454, 1.125, angle)
        }
      }
      for (const dir of [-1, 1])
        for (let j = 0; j < count; j++) {
          // The flue liner fills the other side. Leave the crawlway clear.
          if (wall.ductSide === -dir) continue
          const u = span * ((j + 0.5) / count - 0.5)
          face(
            x + (axis ? u : dir * (a / 2 + 0.061)),
            z + (axis ? dir * (b / 2 + 0.061) : u),
            axis ? (dir < 0 ? Math.PI : 0) : (dir * Math.PI) / 2,
            span / count,
            false,
            j,
          )
        }
    }
  }
  const structure = masonry.group()
  structure.children[0].material = light.wall
  scene.add(structure)
  for (const door of map.doors) {
    const { x, z, axis } = door
    const turn = axis ? 0 : Math.PI / 2
    place(hatch(door, light), x, 0, z, turn, 1, ceiling, 62)
    if (recess(map, { x, z }) < 0.68) {
      light.fill(x, z, '#74c7ff', axis ? 4.1 : 6.8, axis ? 6.8 : 4.1, 0.7, 4.76)
      for (const dir of [-1, 1])
        light.strip(
          x + (axis ? 0 : dir * 1.449),
          4.813,
          z + (axis ? dir * 1.449 : 0),
          0x90c8fc,
          9.2,
          11.4,
          turn,
          (axis ? door.w : door.d) * 0.275,
          0.744,
        )
    }
    const seal = map.seals.find((s) => s.x === x && s.z === z)
    if (seal) gates.push({ seal, m: place(lock(door, light), x, 0, z, turn, 1, scene) })
  }
  const ducts = flues(scene, map, light)
  for (const { x, z, w: a, d: b, h, kind } of map.walls) {
    if (kind === 'wall' || kind === 'sill' || kind === 'seal') continue
    if (kind === 'pinnacle') {
      trim.tube(frame, x, h / 2, z, 0.279, 0.294, h, 24)
      fit(ceiling, light, 'vessel', x, h - 1.831, z, 0.492, 1.071, x, 0.492)
      for (const height of [0.21, h - 0.511, h - 0.176])
        trim.tube(orange, x, height, z, 0.32, 0.32, 0.165, 12)
    } else container(trim, x, z, a, b, h, kind, details, light)
  }
  roof.box(frame, 0, 13.09, 0, 2 * w, 0.18, 2 * d)
  const hull = roof.group()
  hull.children[0].material = light.relief
  ceiling.add(hull)
  const ribs = new Parts()
  for (let x = -92; x <= 92; x += 8) {
    ribs.box(rail, x, 12.44, 0, 0.821, 0.683, 2 * d)
    ribs.box(rim, x, 12.09, 0, 0.792, 0.109, 2 * d)
  }
  for (let z = -72; z <= 72; z += 7) {
    ribs.box(frame, 0, 12.419, z, 2 * w, 0.717, 0.772)
    for (let j = 0; j < 3; j++)
      ribs.tube(
        [frame, rail, orange][j],
        0,
        12.61,
        z + 0.845 + j * 0.599,
        0.271,
        0.271,
        2 * w,
        10,
        0,
        false,
        0,
        Math.PI / 2,
      )
  }
  ceiling.add(light.dress(ribs.group()))
  causeways(map, scene, ceiling, light, place, window)
  const pendants = swing(map, 0).map((l) => {
    const g = pendant(light, tex, l.length)
    g.position.set(l.ax, 12.35, l.az)
    ceiling.add(g)
    return g
  })
  for (const n of map.points) {
    for (let j = 0; j < 96; j++) {
      const a = (Math.PI * j) / 48,
        x = Math.sin(a),
        z = Math.cos(a)
      for (const [r, t] of [
        [map.rad, 0.11],
        [map.rad - 0.39, 0.04],
      ]) {
        trim.box(j % 3 ? orange : rim, n.x + x * r, 0.01, n.z + z * r, r * 0.061, 0.02, t, 0, a)
      }
      if (!(j % 3))
        trim.box(
          rim,
          n.x + x * (map.rad - 0.19),
          0.012,
          n.z + z * (map.rad - 0.19),
          0.08,
          0.026,
          0.322,
          0,
          a + 0.512,
        )
    }
  }
  const dressing = light.dress(trim.group())
  light.wire(dressing)
  scene.add(dressing)
  const orbit = eclipse(ceiling, light, tex)
  const animate = machinery(light, place, rand, ceiling)
  const relic = new T.Group(),
    shard = new Parts()
  shard.tube(0x76ddff, 0, 0, 0, 0.215, 0.215, 0.812, 16, 0, true)
  for (const s of [-1, 1]) {
    shard.tube(frame, 0, 0.423 * s, 0, 0.278, 0.278, 0.211, 16)
    shard.tube(orange, 0, 0.528 * s, 0, 0.285, 0.285, 0.054, 16)
  }
  relic.add(shard.group(), halo(tex.halo, 0x4eceff, 2.6))
  scene.add(relic)
  const pressure = exhaust(light, map)
  ceiling.add(motes(light, software, rand))
  const updateEquipment = equipmentLOD(ceiling, details)
  light.wire(ceiling)
  // Project fittings into the local shadow cameras. Large batches of hull
  // trim surround the light origin, so only the indexed hardware casts here.
  for (const root of [ceiling, details])
    root.traverse((m) => {
      m.castShadow = !software && m.material === light.hardware
    })
  let lastX = Infinity,
    lastZ = Infinity
  return (cam, time, comm, state) => {
    if (!comm) {
      animate(time)
      orbit(time, state)
      for (let i = 0; i < pendants.length; i++) {
        const g = pendants[i],
          l = map.lamps[i]
        const pos = new T.Vector3(l.x, l.y, l.z)
        g.visible =
          cam.position.distanceToSquared(pos) < 45 * 45 && !behindWall(solid, cam.position, pos, 0.24)
        if (!g.visible) continue
        g.rotation.set(l.axis ? -l.angle : 0, 0, l.axis ? 0 : l.angle)
        g.children[1].material.opacity = 0.61 * l.power
        g.children[2].material.color.setHex(0xffdca1).multiplyScalar(l.power)
      }
      for (const b of state.buildings) {
        if (
          b.hp > 0 &&
          !b.build &&
          !b.offline &&
          b.kind !== 'cover' &&
          !(b.kind === 'tap' && !b.t) &&
          Math.hypot(cam.position.x - b.x, cam.position.z - b.z) < 9
        )
          light.glint(new T.Vector3(b.x, b.h * 0.58, b.z), b.t ? 0xff5124 : 0x83bfcf, 6, 3.4)
      }
    }
    colony.update(cam, comm)
    ducts(cam.position, comm)
    light.update(scene, cam, time, comm)
    details.visible = ceiling.visible = !comm
    if (!comm) light.time.value = time
    for (const gate of gates) {
      const { seal, m } = gate
      const open = map.phase >= seal.opens
      if (open && !gate.open) gate.start = time
      gate.open = open
      m.position.y = open ? Math.min(10, (time - gate.start) * 8) : 0
      m.visible = !open || (!comm && m.position.y < 10)
    }
    relic.visible = !!state.relic && !state.relic.carrier
    if (relic.visible) {
      relic.position.set(state.relic.x, 1.68 + Math.sin(time * 3) * 0.19, state.relic.z)
      relic.rotation.y = time * 1.2
    }
    if (!comm) pressure(cam.position)
    if (!comm && Math.hypot(cam.position.x - lastX, cam.position.z - lastZ) > 0.32) {
      updateEquipment(cam.position)
      lastX = cam.position.x
      lastZ = cam.position.z
      for (const { m, near, radius } of close) {
        m.visible =
          m.position.distanceToSquared(cam.position) < near * near &&
          !behindWall(solid, cam.position, m.position, radius)
      }
    }
  }
}
