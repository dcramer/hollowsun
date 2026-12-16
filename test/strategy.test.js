import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { assess, nextProject, opening } from '../server/strategy.js'
import { objective, think } from '../server/ai.js'
import { brood } from '../public/world.js'

test('Each side has three distinct legal openings with paired routes and research', () => {
  const game = new Game(5, true, () => 0)
  for (const t of [0, 1]) {
    const names = new Set(),
      routes = new Set(),
      purchases = new Set()
    const team = game.teams[t]
    const pair = game.players.filter((q) => q.t === t && [1, 4].includes(q.slot))
    for (const roll of [0, 0.5, 0.99]) {
      const plan = (game.plans[t] = opening(game, t, roll))
      names.add(plan.name)
      routes.add(plan.focus)
      for (const p of pair) assert.equal(objective(game, p), game.points[plan.focus])
      team.rigs = 2
      const order = []
      for (const expected of plan.tech) {
        const key = nextProject(game, t)
        assert.equal(key, expected)
        order.push(key)
        team[key] = true
      }
      purchases.add(order.join('/'))
      for (const key of order) team[key] = false
    }
    assert.equal(names.size, 3)
    assert.equal(routes.size, 2)
    assert.equal(purchases.size, 3)
  }
})

test('A pair rotates away from a scouted defense, holds its course and returns to save production', () => {
  const game = new Game(5, true, () => 0)
  const plan = (game.plans[0] = opening(game, 0, 0))
  const pilot = game.players.find((p) => !p.t && p.slot === 1)
  const well = game.points[0]
  const thorn = { x: well.x, z: well.z, h: 2, hp: 112, t: 1, kind: 'sentry' }
  game.buildings.push(thorn)
  game.time = 30
  assess(game, 0)
  assert.equal(plan.focus, 0, 'unseen defenses must not influence the plan')
  assert.equal(plan.threats[0], 0)
  Object.assign(pilot, { x: well.x + 1, z: well.z })
  assess(game, 0)
  assert.equal(plan.threats[0], 2)
  assert.equal(plan.focus, 1)
  assert.equal(objective(game, pilot), game.points[1])
  Object.assign(well, { owner: 0, rig: 'online', contested: true })
  game.time += 6
  assess(game, 0)
  assert.equal(plan.focus, 1)
  game.time += 18
  assess(game, 0)
  assert.equal(objective(game, pilot), well)
  assert.equal(plan.rotations, 2)
  assert(!Object.hasOwn(game.snapshot(), 'plans'))
})
test('Support roles use their ability for a wounded ally even with no enemy in sight', () => {
  for (const t of [0, 1]) {
    const game = new Game(5, false, () => 0)
    const medic = game.add(t),
      patient = game.add(t)
    Object.assign(medic, { x: -60, z: -6, k: t ? 2 : 0, u: t ? 0 : 2, cd: 0 })
    Object.assign(patient, { x: -58, z: -6, hp: 35 })
    think(game, medic)
    assert(medic.input.skill)
    medic.think = 1
    game.tickPlayer(medic, 1 / 30)
    assert.equal(patient.hp, t ? brood[0].hp : 89)
  }
})
test('Help is team-only and location comes from the sender. A nearby bot answers unless ordered elsewhere', () => {
  const game = new Game(5, true, () => 0)
  const p = game.add(0, 'Pilot')
  const enemy = game.players.find((q) => q.t)
  const bots = game.players.filter((q) => !q.t && q.bot)
  bots[0].order = { x: 0, z: 0, until: 30 }
  p.reserve = 0
  game.command(p, { type: 'help', x: 100, z: 200 })
  assert.equal(p.call.text, 'Need ammo')
  assert(Math.abs(p.call.x - p.x) < 0.01)
  const ack = { type: 'ack', from: p.id, until: p.call.until }
  assert(game.command(enemy, ack))
  assert(game.command(p, ack))
  assert(game.command(bots[1], { ...ack, until: 11 }))
  assert(!p.call.by)
  game.time = 2.6
  game.tickPlayer(p, 1 / 30)
  assert(p.call.by)
  assert.notEqual(p.call.by, bots[0].id)
  const helper = bots.find((b) => b.id === p.call.by)
  assert.equal(objective(game, helper).id, 'support' + p.id)
  assert(game.command(bots[2], ack))
  game.time = 10.1
  game.tickPlayer(p, 1 / 30)
  assert.equal(p.call, null)
})

test('First two raiders search opposite bays, share negative sightings and converge after scouting', () => {
  for (let start = 0; start < 4; start++) {
    const game = new Game(5, true, () => start)
    for (const t of [0, 1]) {
      const survey = game.surveys[t]
      const team = game.teams[t]
      const first = game.players.find((q) => q.t === t && !q.slot)
      const scout = game.players.find((q) => q.t === t && q.slot === 2)
      const base = game.cores[1 - t]
      game.time = 76
      team.rigs = 1
      const bay = objective(game, scout)
      assert(bay.run)
      team.rigs = 3
      const other = objective(game, first)
      assert.notEqual(bay.id, other.id)
      const empty = bay.id === base.name ? other : bay
      survey.scout(game, [{ ...scout, x: empty.x, z: empty.z }])
      assert(!survey.stronghold)
      assert(survey.checked.has(empty.id))
      assert.equal(objective(game, scout).id, base.name)
      assert.equal(objective(game, first).id, base.name)
      survey.scout(game, [{ ...scout, x: base.x + 4 * base.dx, z: base.z }])
      assert.equal(survey.stronghold?.name, base.name, base.name)
    }
  }
})
test('A Spitter tries to keep distance from a pursuing marine', () => {
  const game = new Game(5, false, () => 0)
  const medic = game.add(1)
  const marine = game.add(0)
  Object.assign(medic, { x: -60, z: -6, k: 2, yaw: Math.PI / 2, safe: 0 })
  Object.assign(marine, { x: -55, z: -6, safe: 0 })
  think(game, medic)
  assert.equal(medic.focus, marine.id)
  assert(medic.input.f < 0)
})

test('The near and far crossings follow the team spawn without scouting the opposing bay', () => {
  for (let i = 0; i < 4; i++) {
    const game = new Game(5, true, () => i)
    const plan = opening(game, 1, 0)
    const near = i < 2 ? 0 : 2
    assert.equal(plan.focus, near)
    assert.equal(plan.sectors[2], 2 - near)
    assert.equal(opening(game, 1, 0.5).focus, 1)
    assert(!game.surveys[1].stronghold)
    game.plans[1] = plan
    for (const q of game.players.filter((p) => p.t && [1, 2, 4].includes(p.slot))) {
      assert.equal(objective(game, q), game.points[q.slot === 2 ? 2 - near : near])
    }
  }
})
