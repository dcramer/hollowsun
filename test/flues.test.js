import assert from 'node:assert/strict'
import test from 'node:test'
import { arena, inDuct, move, throat, sill, ductHeight } from '../public/world.js'
import { Survey } from '../server/sight.js'

function start(v, sign = 1, t = 1, k = 0) {
  return {
    x: v.x - (v.axis ? 0 : sign * (v.w / 2 + 1.4)),
    z: v.z - (v.axis ? sign * (v.d / 2 + 1.4) : 0),
    y: 0,
    vy: 0,
    ground: true,
    t,
    k,
    yaw: v.axis ? Math.PI * (sign + 1) * 0.5 : (sign * Math.PI) / 2,
    input: { climb: true, f: 1, jump: true },
  }
}
test('Every flue has two reachable lips. A Skitter climbs, traverses above head height and drops out', () => {
  const m = arena()
  assert.equal(m.vents.length, 12)
  for (const v of m.vents)
    for (const sign of [1, -1]) {
      const p = start(v, sign)
      const along = () => sign * (v.axis ? p.z - v.z : p.x - v.x)
      const edge = (v.axis ? v.d : v.w) / 2
      assert(Math.abs((v.axis ? v.w : v.d) - throat) < 1e-6)
      let climbed = false,
        entered = false,
        fell = false
      for (let i = 0; i < 145; i++) {
        move(m, p, 1 / 30)
        p.input.jump = false
        if (p.cling && p.y > 2) climbed = true
        if (inDuct(m, p)) {
          assert(p.y >= sill && p.y + 0.66 <= ductHeight + 0.001)
          entered = true
        }
        if (along() > edge + 0.36) {
          p.input = {}
          if (p.ground && p.y === 0) {
            fell = true
            break
          }
        }
      }
      assert(
        climbed && entered && fell,
        JSON.stringify([v.x, v.z, sign, p.x, p.y, p.z, climbed, entered, fell]),
      )
    }
})
test('Walking under a flue does not grant access. No other form fits even when airborne', () => {
  const m = arena()
  const v = m.vents[3]
  for (const [t, k] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
  ]) {
    const p = start(v, 1, t, k)
    p.input.climb = false
    if (k !== 0 || !t) {
      p.y = sill
      p.ground = false
    }
    for (let i = 0; i < 61; i++) {
      move(m, p, 1 / 30)
      p.input.jump = false
    }
    assert(!inDuct(m, p) && p.x <= v.x - v.w / 2)
  }
})
test('The sill and lintel block the view below and above the crawl space, and the opening stays clear', () => {
  const map = arena(),
    survey = new Survey(map, 0),
    v = map.vents[3],
    p = start(v, 1),
    q = start(v, -1)
  assert(!survey.sees([p], q))
  p.y = q.y = sill
  assert(survey.sees([p], q))
  p.y = q.y = ductHeight
  assert(!survey.sees([p], q))
})
