import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { playerContact, rememberPose, rewindTicks, updatePose } from '../server/hitboxes.js'
import { objective } from '../server/ai.js'
import { brood, clearance, dist, kits, move, siegeTime } from '../public/world.js'

function pair() {
  const game = new Game(5, false, () => 0)
  const marine = game.add(0, 'Pilot'),
    alien = game.add(1, 'Runner')
  Object.assign(marine, { x: -60, z: -6, yaw: Math.PI / 2, safe: 0 })
  Object.assign(alien, { x: -58.18, z: -6, yaw: -Math.PI / 2, pitch: 0, safe: 0 })
  game.map.contacts = game.players
  return { game, marine, alien }
}

test('Running and dashing stop at an enemy body across frame rates. A strafe can slide past', () => {
  for (const fps of [30, 60, 144]) {
    for (const dash of [0, 0.24]) {
      const { game, marine, alien } = pair()
      const radius = clearance(marine) + clearance(alien)
      Object.assign(marine, { input: { f: 1, sprint: true }, dash, dx: 1, dz: 0 })
      for (let i = 0; i < fps; i++) {
        move(game.map, marine, 1 / fps)
        assert(dist(marine, alien) >= radius - 1e-6)
      }
      assert(marine.x < alien.x && dist(marine, alien) < radius + 0.01)
      marine.input.r = 1
      for (let i = 0; i < fps; i++) move(game.map, marine, 1 / fps)
      assert(marine.x > alien.x && marine.z > alien.z + 0.9)
    }
  }
})
test('Friendly, elevated and dead players leave the deck clear', () => {
  for (const change of [{ t: 0 }, { y: 3.42 }, { hp: 0 }]) {
    const { game, marine, alien } = pair()
    Object.assign(alien, change)
    marine.input = { f: 1 }
    for (let i = 0; i < 24; i++) move(game.map, marine, 1 / 30)
    assert(marine.x > alien.x)
  }
})
test('Talons, mandibles and horns need pitch, facing and a clear path to the animated target', () => {
  for (const k of [0, 1, 4]) {
    const { game, marine, alien } = pair()
    Object.assign(alien, { k, x: marine.x + brood[k].reach })
    for (const pitch of [-1.48, 1.48]) {
      alien.pitch = pitch
      game.fire(alien)
      assert.equal(marine.hp, marine.max, brood[k].name)
    }
    alien.pitch = 0
    alien.yaw = Math.PI / 2
    game.fire(alien)
    assert.equal(marine.hp, marine.max)
    alien.yaw = -Math.PI / 2
    game.map.walls.push({ x: (alien.x + marine.x) / 2, z: alien.z, w: 0.15, d: 4, h: 4 })
    game.fire(alien)
    assert.equal(marine.hp, marine.max)
    game.map.walls.pop()
    alien.pitch = k === 4 ? -0.36 : 0
    game.fire(alien)
    assert.equal(marine.hp, marine.max - brood[k].damage)
  }
})
test('A low barricade catches a bite and blocks damage to the marine behind it', () => {
  const { game, marine, alien } = pair()
  const wall = { kind: 'cover', x: marine.x + 0.96, z: marine.z, w: 0.4, d: 3, h: 1.2, hp: 200, t: 0 }
  game.buildings.push(wall)
  game.fire(alien)
  assert(wall.hp < 200)
  assert.equal(marine.hp, marine.max)
})
test('The server caps pose rewind by measured round trip, age and available history', () => {
  assert.equal(rewindTicks(10, 9.85, 0), 1)
  assert.equal(rewindTicks(10, 9.9, 100), 4)
  assert.equal(rewindTicks(10, 9.71, 340), 6)
  for (const time of [NaN, undefined, 10.05, 9.1]) assert.equal(rewindTicks(10, time, 120), 0)
  assert.equal(rewindTicks(10, 9.85, undefined), 0)
  const { game, marine, alien } = pair()
  for (let i = 0; i <= 6; i++) {
    game.time = 1 + i / 30
    alien.z = -6 + i * 0.22
    rememberPose(alien, updatePose(alien, game.time, 1 / 30))
  }
  const contact = (rewind) => playerContact(alien, game.time, -60, 0.44, -6, 1, 0, 0, 5, 0, rewind)
  assert(!contact(0))
  assert.equal(contact(6).name, 'head')
  const shot = () => game.bullet(marine, kits[0], -60, 0.44, -6, 1, 0, 0, 0, 5, 5, null, 6)
  game.map.walls.push({ x: -59.2, z: -6, w: 0.1, d: 2, h: 2 })
  shot()
  assert.equal(alien.hp, 105)
  game.map.walls.pop()
  shot()
  assert.equal(alien.hp, 105 - 27 * 1.5)
  assert.equal(alien.z, -6 + 6 * 0.22)
  game.spawn(alien)
  assert(!contact(6), 'a previous life must not be hittable')
})
test('Defenders respect manual orders, split off from patrols during a raid and release after the alert', () => {
  const game = new Game(5, true, () => 0)
  const allies = game.players.filter((p) => !p.t)
  game.damage(game.cores[0], 100)
  const recalled = () => allies.filter((p) => objective(game, p).id === 'defend')
  assert.equal(recalled().length, 1)
  const guard = recalled()[0]
  guard.order = { x: 0, z: 0 }
  assert.equal(objective(game, guard), guard.order)
  assert.equal(recalled().length, 1)
  game.time += 13
  assert.equal(recalled().length, 0)
})
test('Eclipse and shield failure release the full Skitter siege damage', () => {
  const { game, alien } = pair()
  const base = game.cores[0]
  Object.assign(alien, { x: base.x + 5, z: base.z })
  function damage() {
    const health = base.hp
    game.damage(base, 100, alien)
    return health - base.hp
  }
  assert.equal(damage(), 5)
  game.teams[1].breach = true
  assert.equal(damage(), 78)
  game.teams[1].breach = false
  game.time = siegeTime
  assert.equal(damage(), 100)
})

test('Attack side, remaining time and grip survive a missing event packet and reset on spawn', () => {
  const { game, alien: p } = pair()
  const clock = () =>
    game
      .snapshot()
      .players.find((row) => row[0] === p.id)
      .slice(-2)
  game.fire(p)
  game.snapshot()
  p.cool = 0.17
  p.cling = 1
  p.grip = 0.43
  assert.deepEqual(clock(), [0.17, 0.43])
  game.fire(p)
  assert(clock()[0] < 0)
  game.spawn(p)
  assert.deepEqual(clock(), [0, 0])
  game.fire(p)
  assert(clock()[0] > 0)
})
