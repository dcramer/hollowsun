import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { advanceRounds, bodyEntry } from '../server/rounds.js'
import { accuracy, sprint } from '../public/handling.js'
import { arena, move, eyeHeight } from '../public/world.js'

function lane() {
  const game = new Game(5, false),
    p = game.add(0, 'Scout'),
    q = game.add(1, 'Hunter')
  Object.assign(p, { x: -64, z: 0, y: 0, yaw: Math.PI / 2, pitch: 0, ground: true, input: {}, safe: 0 })
  Object.assign(q, { x: -44, z: 0, y: 0, ground: true, safe: 0 })
  p.pitch = Math.atan2(0.35 - eyeHeight(game.map, p), 20)
  game.events.length = 0
  return { game, p, q }
}
test('A distant target can leave the flight path and the report precedes the impact', () => {
  for (const dodge of [true, false]) {
    const { game, p, q } = lane()
    game.fire(p)
    assert.equal(game.rounds.length, 1)
    assert.deepEqual(
      game.events.map((e) => e[0]),
      ['report'],
    )
    advanceRounds(game, 1 / 30)
    assert.equal(q.hp, q.max)
    if (dodge) q.z += 1.2
    for (let i = 0; i < 10; i++) advanceRounds(game, 1 / 30)
    assert.equal(q.hp === q.max, dodge)
    assert.equal(game.events.filter((e) => e[0] === 'shot').length, 1)
    assert.equal(game.events.find((e) => e[0] === 'shot').at(-1), dodge ? 'stone' : 'sap')
    assert.equal(game.rounds.length, 0)
  }
})
test('Moving cover can intercept a shot already in flight and scatter impacts stay independent', () => {
  const { game, p, q } = lane()
  p.k = 1
  p.pitch = 0
  game.fire(p)
  assert.equal(game.rounds.length, 8)
  advanceRounds(game, 1 / 30)
  const cover = { kind: 'cover', t: 1, id: 105, x: -50, z: 0, w: 0.5, d: 6, h: 4, hp: 180, max: 180 }
  game.buildings.push(cover)
  for (let i = 0; i < 5; i++) advanceRounds(game, 1 / 30)
  assert.equal(q.hp, q.max)
  assert(cover.hp < cover.max)
  assert.equal(game.events.filter((e) => e[0] === 'report').length, 1)
  assert.equal(
    game.events.filter((e) => e[0] === 'shot' && e.at(-1) === 'sap' && e[6] === cover.id).length,
    8,
  )
  game.fire(p)
  game.reset()
  assert.equal(game.rounds.length, 0)
})
test('Round shoulders, burst recovery, sprint and midair steering affect combat', () => {
  const { game, p, q } = lane()
  assert.equal(bodyEntry(game.map, q, -50, 0.64, 0.33, 1, 0, 0), Infinity)
  assert(Number.isFinite(bodyEntry(game.map, q, -50, 0.35, 0.33, 1, 0, 0)))
  p.input = { sprint: true, f: 1 }
  assert(sprint(p))
  p.input.fire = true
  assert(!sprint(p))
  game.fire(p)
  const hip = accuracy(p)
  p.input = { aim: true }
  const careful = accuracy(p)
  assert(careful.lift > 0 && hip.lift > careful.lift && hip.cone > careful.cone)
  for (let i = 0; i < 15; i++) game.tickPlayer(p, 1 / 30)
  assert.equal(accuracy(p).lift, 0)
  const grounded = { ...p, vx: 4, input: { f: -1 } },
    air = { ...grounded, ground: false, y: 1, vy: 0 }
  const map = arena()
  for (let i = 0; i < 3; i++) {
    move(map, grounded, 1 / 30)
    move(map, air, 1 / 30)
  }
  assert(grounded.vx < 0 && air.vx > 0)
})
