import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { kits, brood, role } from '../public/world.js'

// Exercise the same 30 Hz clock as the match, including travel, recovery
// and a deliberate miss. Read hit and death times from the simulation.
function duel({ hunter = false, plated = false, ambush = false, miss = false, head = false } = {}) {
  const g = new Game(5, false)
  const a = g.add(0, 'Keeper'),
    b = g.add(1, 'Hunter')
  // Keep the duel outside the healing radius of the Armory.
  Object.assign(a, { x: -60, z: -6, safe: 0, yaw: Math.PI / 2, pitch: Math.atan2(0.31 - 1.58, 5) })
  Object.assign(b, {
    x: hunter ? -58.18 : -55,
    z: -6,
    safe: 0,
    yaw: hunter || head ? -Math.PI / 2 : Math.PI / 2,
    pitch: 0,
    ambush: ambush ? 1 : 0,
  })
  const [p, q] = hunter ? [b, a] : [a, b]
  p.input = { aim: !hunter, fire: true }
  if (plated) {
    q.max += 35
    q.hp = q.max
  }
  const yaw = p.yaw,
    hits = []
  for (let i = 0; i < 90 && q.hp; i++) {
    if (miss && i === 0) p.yaw = 0
    else p.yaw = yaw
    const before = q.hp
    g.tick(1 / 30)
    if (before > q.hp) hits.push(i)
  }
  assert.equal(q.hp, 0)
  assert.equal(p.kills, 1)
  return hits
}

test('Carbine needs four body hits, a miss costs six ticks and plating buys two extra hits', () => {
  // Facing the shooter puts the projecting skull in front of the torso.
  assert.deepEqual(duel({ head: true }), [0, 6, 12])
  assert.deepEqual(duel(), [0, 6, 12, 18])
  assert.deepEqual(duel({ miss: true }), [6, 12, 18, 24])
  assert.deepEqual(duel({ plated: true }), [0, 6, 12, 18, 24, 30])
})
test('Skitter needs three hits in the open, two from ambush. Plating buys a response window', () => {
  assert.deepEqual(duel({ hunter: true }), [0, 11, 22])
  assert.deepEqual(duel({ hunter: true, ambush: true }), [0, 11])
  assert.deepEqual(duel({ hunter: true, plated: true, ambush: true }), [0, 11, 22])
  assert.deepEqual(duel({ hunter: true, plated: true }), [0, 11, 22, 33])
})
test('All ten attack cycles respect their nominal cadence on the fixed clock', () => {
  for (const [t, list] of [kits, brood].entries())
    for (const [k, kit] of list.entries()) {
      const g = new Game(5, false)
      const p = g.add(t, 'Pilot')
      Object.assign(p, { k, ammo: kit.mag, input: { fire: true }, safe: 0 })
      const times = []
      for (let j = 0; j < 60 && times.length < 3; j++) {
        g.events = []
        g.tickPlayer(p, 1 / 30)
        if (g.events.some((e) => ['report', 'slash', 'spit'].includes(e[0]))) times.push(j)
      }
      const t0 = Math.round(role(p).delay * 30)
      assert.deepEqual(times, [0, t0, 2 * t0], kit.name)
    }
})
test('Rushing through a target ends the pounce at contact without a free strike', () => {
  const g = new Game(5, false)
  const p = g.add(1, 'Hunter'),
    target = g.add(0, 'Scout')
  Object.assign(p, { x: -60, z: 0, yaw: Math.PI / 2, safe: 0, input: { skill: true } })
  Object.assign(target, { x: -55, z: 0, safe: 0 })
  for (let i = 0; i < 9; i++) g.tick(1 / 30)
  assert.equal(p.dash, 0)
  assert(p.x < target.x - 0.65 && p.x > target.x - 1)
  assert.equal(target.hp, target.max)
  p.input.fire = true
  g.tick(1 / 30)
  assert.equal(target.hp, target.max - brood[0].damage)
})
