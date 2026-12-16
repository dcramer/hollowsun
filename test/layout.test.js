import test from 'node:test'
import assert from 'node:assert/strict'
import { arena, inBounds, move, canBuild, hitBox, inBox } from '../public/world.js'
import { deckHit, groundAt, masonry, raster } from '../public/layout.js'
import { Survey } from '../server/sight.js'

test('The exterior and four shafts are outside the buildable and navigable floor', () => {
  const map = arena()
  for (const [x, z] of [
    [-74, -43],
    [71, 48],
    [-27, -38],
    [23, 40],
    [-64, 12],
    [64, -11],
  ]) {
    const p = { x: x * map.s, z: z * map.s }
    assert(!inBounds(map, p))
    assert.equal(canBuild(map, map.points, [], 0, 'gate', p), 'Site obstructed')
  }
  for (const p of [...map.points, ...map.bases]) assert(inBounds(map, p))
})

test('Both spans can be crossed uphill and downhill without jumping or losing ground', () => {
  const m = arena()
  for (const b of m.bridges)
    for (const dir of [-1, 1]) {
      const p = {
        x: b.x - dir * (b.w / 2 + 0.5),
        z: b.z,
        y: 0,
        vy: 0,
        ground: true,
        input: { f: 1 },
        yaw: (dir * Math.PI) / 2,
        t: 1,
        k: 4,
      }
      let high = 0
      for (let i = 0; i < 400 && dir * (p.x - b.x) < b.w / 2 + 0.5; i++) {
        move(m, p, 1 / 30)
        assert(p.ground)
        assert(Math.abs(p.y - groundAt(m, p.x, p.z)) < 0.0001)
        high = Math.max(high, p.y)
      }
      assert.equal(high, b.h)
      assert.equal(p.y, 0)
      assert(dir * (p.x - b.x) > b.w / 2)
    }
})

test('A raised crest blocks the field view and intercepts a level shot', () => {
  const m = arena()
  const scan = new Survey(m, 0)
  for (const b of m.bridges) {
    const left = { x: b.x - b.w / 2, z: b.z, y: 0, t: 0, k: 0 },
      right = { ...left, x: b.x + b.w / 2 }
    assert(!scan.sees([left], right))
    const at = deckHit(m, left.x, 1.5, b.z, b.w, 0, 0)
    assert(Math.abs(groundAt(m, left.x + at * b.w, b.z) - 1.5) < 1e-6)
    left.y = right.y = b.h
    assert(scan.sees([left], right))
    assert.equal(deckHit(m, left.x, b.h + 0.01, b.z, b.w, 0, 0), Infinity)
  }
})
test('An oblique wall uses its actual angle for sight, power, and walking', () => {
  const b = masonry(-8, -8, 8, 8, 1)
  const m = { ...arena(), human: [b], solids: [b], walls: [b], doors: [] }
  assert(inBox(b, 2, 1.8))
  assert(!inBox(b, 2, 3))
  assert.equal(hitBox(-3, 1, 3, 6, 0, -6, b), 0.5)
  const cells = new Set()
  raster({ w: 12, d: 12 }, b, 24, 24, (i) => cells.add(i))
  assert(cells.has(14 * 24 + 14))
  assert(!cells.has(14 * 24 + 7))
  const p = { x: -4, z: -1, y: 0, vy: 0, ground: true, input: { f: 1 }, yaw: Math.PI / 2, t: 0, k: 0 }
  for (let i = 0; i < 50; i++) move(m, p, 1 / 30)
  assert(p.x > 0 && p.z > p.x)
  assert(!inBox(b, p.x, p.z, 0.32))
})
