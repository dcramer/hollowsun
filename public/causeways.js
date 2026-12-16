import { fit } from './interiors.js'
import { marking } from './fabrication.js'
import * as T from '/three/build/three.module.min.js'
import { Parts } from './models.js'
import { deckHeight } from './layout.js'

// Camera, footsteps and projectiles all use this same cross-section.
export function causeways(map, scene, ceiling, light, place, window) {
  const brass = 0xef7821,
    stone = 0x9aafb9,
    slate = 0x233041
  for (const b of map.bridges) {
    const { x, z, w, d, h, run } = b
    const span = new Parts(),
      ribs = new Parts()
    const rise = Math.atan2(h, run),
      hyp = Math.hypot(h, run)
    span.box(stone, x, h - 0.17, z, w - 2 * run, 0.34, d)
    const width = d / 2
    for (const dir of [-1, 1]) {
      const c = x + dir * (w - run) * 0.5
      // Offset along the face normal to align the top perfectly at both joins.
      span.box(
        stone,
        c - dir * 0.17 * Math.sin(rise),
        h / 2 - 0.17 * Math.cos(rise),
        z,
        hyp,
        0.34,
        d,
        0,
        0,
        -dir * rise,
      )
      for (const side of [-1, 1]) {
        const edge = z + side * (width - 0.15)
        ribs.box(brass, c, h / 2 + 0.031, edge, hyp, 0.062, 0.18, 0, 0, -dir * rise)
        for (const v of [0, 0.17]) {
          ribs.box(brass, c, h / 2 + 0.016, edge - side * (0.44 + v), hyp, 0.03, 0.044, 0, 0, -dir * rise)
        }
      }
      for (let j = 1; j < 19; j++) {
        const u = x + dir * (w / 2 - (run * j) / 19)
        ribs.box(stone, u, deckHeight(b, u) + 0.01, z, 0.058, 0.025, d, 0, 0, -dir * rise)
      }
      const edge = z + dir * (width - 0.15)
      ribs.box(brass, x, h + 0.031, edge, w - 2 * run, 0.062, 0.18)
      for (const v of [0, 0.17])
        ribs.box(brass, x, h + 0.016, edge - dir * (0.44 + v), w - 2 * run, 0.03, 0.044)
    }
    const deck = span.group()
    deck.children[0].material = light.deck
    scene.add(deck)
    const count = 6
    for (let j = 0; j <= count; j++) {
      const u = x + w * (j / count - 0.5),
        y = deckHeight(b, u)
      for (const s of [-1, 1]) {
        const edge = z + s * (width - 0.16)
        ribs.box(slate, u, y + 3.81, edge, 0.443, 7.62, 0.334)
        ribs.box(stone, u, y + 3.81, edge, 0.244, 7.62, 0.492)
        ribs.box(brass, u, y + 1.12, edge, 0.345, 0.817, 0.547)
        const angle = s > 0 ? Math.PI : 0
        fit(ceiling, light, 'bracket', u, y + 5.707, edge - s * 0.213, 1.21, 1.284, angle, 1.336)
        fit(ceiling, light, 'trunk', u, y + 2.031, edge - s * 0.241, 0.808, 1.15, angle, 0.774)
        // A few isolated repair lamps graze the inner face of the cabinets.
        if (j % 2 === 1 && s === -Math.sign(z)) {
          const led = z < 0 ? 0xffb76e : 0xa9dcff
          ribs.box(slate, u, y + 3.983, edge - s * 0.649, 1.572, 0.261, 1.268)
          ribs.box(stone, u, y + 3.876, edge - s * 1.228, 1.641, 0.183, 0.186)
          ribs.box(led, u, y + 3.814, edge - s * 0.978, 1.368, 0.078, 0.313, 0, 0, 0, true)
          light.strip(u, y + 3.713, edge - s * 1.169, led, 5.87, 6.85, 0, 0.707, 0.694)
          light.fill(u, edge - s * 1.169, z < 0 ? '#ffa873' : '#b6d7ff', 3.9, 3.4, 0.51, y + 3.713)
        }
      }
      ribs.box(slate, u, y + 7.51, z, 0.73, 0.491, d)
      ribs.box(0x8da4b2, u, y + 7.267, z, 0.343, 0.097, d * 0.627, 0, 0, 0, true)
      if (j === count) continue
      const mid = u + w / count / 2
      // Step the pressure cabinets up each ramp. A continuous pipe chase
      // follows the slope above them. Keep the outer glass and its sill free.
      const glazed = z < 0 || j === 0 || j === count - 1
      for (const side of [-1, 1]) {
        const wall = z + side * (width - 0.052),
          turn = side > 0 ? Math.PI : 0
        const far = u + w / count
        const deck = deckHeight(b, mid)
        const delta = deckHeight(b, far) - y
        const angle = Math.atan2(delta, w / count)
        const span = Math.hypot(w / count, delta)
        const stripe = z < 0 ? 0x3299ba : brass
        for (let i = 0; i < 2; i++) {
          const Y = deck + 0.331 + i * 0.128
          ribs.tube(
            i ? stone : slate,
            mid,
            Y,
            wall - side * 0.095,
            0.061,
            0.061,
            span,
            12,
            0,
            false,
            0,
            Math.PI / 2 + angle,
          )
        }
        if (glazed && side === Math.sign(z)) continue
        for (let k = 0; k < 3; k++) {
          const Y = deck + 4.51 + k * 0.377
          const off = wall - side * 0.151
          ribs.tube(
            [stone, slate, stripe][k],
            mid,
            Y,
            off,
            0.168,
            0.168,
            span,
            14,
            0,
            false,
            0,
            Math.PI / 2 + angle,
          )
          for (const d of [-0.31, 0.31])
            ribs.tube(
              stone,
              mid + (d * w) / count,
              Y + d * delta,
              off,
              0.19,
              0.19,
              0.113,
              14,
              0,
              false,
              0,
              Math.PI / 2 + angle,
            )
        }
        const order =
          z < 0 ? ['manifold', 'relay', 'intake', 'access'] : ['freight', 'access', 'relay', 'freight']
        for (const d of [-1, 1]) {
          const X = mid + ((d * w) / count) * 0.206
          const Y = deckHeight(b, X) + 2.198
          const part = order[(j + (d === 1 ? 2 : 0) + (side === 1 ? 1 : 0)) % 4]
          const size = (w / count - 1.39) / 2
          if (part === 'manifold') fit(ceiling, light, part, X, Y, wall, size / 1.974, 0.949, turn)
          else fit(ceiling, light, part, X, Y, wall, size / 1.66, 1.395, turn)
          ribs.box(slate, X, Y + 1.387, wall, size, 0.357, 0.312)
          ribs.box(stripe, X, Y + 1.407, wall - side * 0.163, size * 0.95, 0.177, 0.028)
          if (d === 1) marking(ceiling, light, X, Y + 1.406, wall - side * 0.181, 0.684, 0.174, 9, turn)
          ribs.box(slate, X, Y - 1.327, wall, size, 0.254, 0.225)
        }
        fit(ceiling, light, 'trunk', mid, deck + 2.375, wall, 0.829, 1.19, turn)
      }
      if (glazed) {
        const side = Math.sign(z)
        place(
          window,
          mid,
          deckHeight(b, mid) + 0.27,
          z + side * (width - 0.04),
          side < 0 ? 0 : Math.PI,
          w / count / 7.7,
          ceiling,
          51,
        )
      }
    }
    ceiling.add(light.dress(ribs.group()))
  }
}
