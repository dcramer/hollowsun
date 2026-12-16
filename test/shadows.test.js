import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../server/game.js'
import { think } from '../server/ai.js'
import { arena, inBox } from '../public/world.js'
import { darkness, rooted } from '../public/scouting.js'
import { lamplight, swing } from '../public/pendulums.js'

test('A swinging lamp clears the vault supports through an entire beat cycle', () => {
  const map = arena()
  for (let i = 0; i < 500; i++) {
    for (const l of swing(map, i * 0.1)) {
      assert(
        !map.solids.some((b) => b.h > l.y - 0.31 && inBox(b, l.x, l.z, 0.41)),
        JSON.stringify([l.ax, l.az, l.y, l.x, l.z]),
      )
    }
  }
})
test('Cover between the cage and a crouched Brood blocks detection by the moving pool', () => {
  const map = { lamps: [{ x: -3, y: 4, z: 0, fx: 0, fz: 0, power: 1 }], solids: [], forts: [], sites: [] }
  const p = { x: 0, z: 0 }
  assert.equal(lamplight(map, p), 1)
  map.forts.push({ x: -1, z: 0, w: 0.4, d: 2, h: 2 })
  assert.equal(lamplight(map, p), 0)
})
test('Damage trips a Drill, repair stops flickering and destruction creates a temporary outage without Root healing', () => {
  const g = new Game(5, false),
    n = g.points[1]
  g.nextAI = Infinity
  n.owner = 0
  n.value = -1
  assert.equal(g.action(0, 'tap', n), undefined)
  const b = g.buildings.at(-1)
  g.tickStructures(9)
  const cycle = () => g.tick(1 / 30)
  cycle()
  assert.equal(g.map.current[1], 1)
  assert.equal(darkness(g.map, n), 0)
  g.damage(b, b.hp * 0.63)
  const levels = new Set()
  for (let i = 0; i < 105; i++) {
    cycle()
    levels.add(g.map.faults[1])
  }
  assert.equal(levels.size, 2)
  const engineer = g.add(0, 'Artificer')
  Object.assign(engineer, { x: n.x + 2.3, z: n.z, input: { work: true } })
  g.tickStructures(22)
  assert.equal(b.hp, b.max)
  for (let i = 0; i < 105; i++) {
    cycle()
    assert.equal(g.map.faults[1], 0)
  }
  g.damage(b, 9999)
  cycle()
  assert.equal(g.map.faults[1], 1)
  assert(darkness(g.map, n) > 0.9)
  assert(!rooted(g.map, { ...n, t: 1, y: 0, ground: true }))
  g.time += 9
  cycle()
  assert(g.map.faults[1] > 0 && g.map.faults[1] < 1)
  g.time += 2
  cycle()
  assert.equal(g.map.faults[1], 0)
})
test('A silent flank evades a Vanguard patrol until the scout turns or the attacker makes noise', () => {
  const g = new Game(5, false),
    p = g.add(0, 'Scout'),
    q = g.add(1, 'Skitter')
  Object.assign(p, { x: -3, y: 0, z: 0, yaw: -Math.PI / 2, order: { x: -8, z: 0 }, safe: 0 })
  Object.assign(q, { x: 3, y: 0, z: 0, noise: 0, marked: 0, safe: 0, ambush: 0 })
  think(g, p)
  assert.notEqual(p.focus, q.id)
  p.yaw = Math.PI / 2
  think(g, p)
  assert.equal(p.focus, q.id)
  p.yaw = -Math.PI / 2
  q.noise = 0.22
  think(g, p)
  assert.equal(p.focus, q.id)
})
test('A crouch can cross the Fusion approach in cover. Standing, dashing and exposure break stealth', async () => {
  const { concealed } = await import('../public/scouting.js')
  const m = arena(),
    p = { x: -34, z: -6.25, y: 0, k: 0, t: 1, walk: 2.93, crouch: 1, ground: true }
  for (; p.x < -12.5; p.x += 0.25) assert(concealed(m, p), String(p.x))
  for (const patch of [{ crouch: 0 }, { dash: 1 }, { noise: 0.2 }, { ground: false }])
    assert(!concealed(m, { ...p, ...patch }))
  assert(!concealed(m, { ...p, x: 0, z: 0 }))
})
