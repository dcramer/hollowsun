import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { extract } from '../server/fragments.js'
import {
  arena,
  setPassages,
  blocked,
  inDuct,
  projectCost,
  seams,
  siegeTime,
  tech,
  classCost,
  obstacles,
  role,
} from '../public/world.js'

function step(game, seconds) {
  for (let i = 0; i < seconds * 30; i++) game.tick(1 / 30)
}
function unlock(g, n) {
  if (n === 2 && !g.map.phase) unlock(g, 1)
  g.harvest = seams[n - 1]
  extract(g, 1 / 30)
}
test('Extraction opens the same passages for late clients, both species, and AI. The reset reseals them', () => {
  for (const size of [5]) {
    const g = new Game(size, false, () => 0)
    const routes = g.routes
    for (const n of [0, 1, 2]) {
      if (n) unlock(g, n)
      const client = arena(size)
      setPassages(client, g.snapshot().phase)
      for (const box of client.seals) {
        const a = { x: box.x - box.w / 2 - 0.65, z: box.z },
          b = { x: box.x + box.w / 2 + 0.65, z: box.z }
        const cut = n < box.opens
        for (const map of [client, g.map])
          for (const walls of [map.walls, map.solids, map.human])
            assert.equal(blocked({ walls }, a, b, 0.05), cut)
        if (!cut) for (const path of g.routes) assert.deepEqual(path(a, b), [b])
      }
    }
    assert.notEqual(g.routes, routes)
    g.reset()
    assert.equal(g.routes, routes)
    assert.equal(g.map.walls.filter((w) => w.opens).length, 4)
    assert.equal(g.relic, null)
  }
})
test('Extraction builds pressure independently of the final siege', () => {
  const g = new Game(5, false)
  g.teams[1].rigs = 2
  extract(g, 1)
  assert.equal(g.harvest, 2)
  const base = g.cores[0],
    hp = base.hp
  g.damage(base, 100)
  assert.equal(base.hp, hp - 10)
  g.time = siegeTime
  g.damage(base, 100)
  assert.equal(base.hp, hp - 110)
})
test('A carrier drops on death. The other side can steal and deliver once, accelerating research', () => {
  const g = new Game(5, false)
  const a = g.add(0, 'June'),
    b = g.add(1, 'Ivy'),
    ally = g.add(1, 'Mar')
  unlock(g, 1)
  const { x, z } = g.relic
  assert.equal(g.relic.origin, 'A')
  Object.assign(a, { x, z, safe: 0 })
  extract(g, 0.05)
  assert.equal(g.relic.carrier, a.id)
  assert.match(g.command(a, { type: 'kit', k: 1 }), /fragment/)
  g.damage(a, 1000)
  extract(g, 0.05)
  assert.equal(g.relic.carrier, 0)
  Object.assign(b, { x, z })
  g.time += 1
  extract(g, 0.05)
  assert(b.carrying)
  const team = g.teams[1]
  team.project = { kind: 'power', left: 20 }
  b.x = g.cores[1].x + g.cores[1].dx * 5
  b.z = g.cores[1].z
  extract(g, 0.05)
  extract(g, 0.05)
  assert.equal(team.funds, 154)
  assert.equal(team.project.left, 4)
  assert.deepEqual([a.lumen, b.lumen, ally.lumen], [4, 9, 9])
  assert.equal(b.deliveries, 1)
  assert.equal(g.relic, null)
  assert(!b.carrying)
})
test('Relic remains retrievable after a disconnect in a vent and expires on schedule', () => {
  const g = new Game(5, false),
    p = g.add(1, 'Ivy')
  unlock(g, 2)
  const { x, z, until } = g.relic
  assert.equal(g.relic.origin, 'C')
  Object.assign(p, { x, z })
  extract(g, 0.05)
  assert(p.carrying)
  p.x = g.map.vents[0].x
  p.z = g.map.vents[0].z
  extract(g, 0.05)
  g.remove(p)
  extract(g, 0.05)
  assert.equal(g.relic.carrier, 0)
  assert.deepEqual([g.relic.x, g.relic.z], [x, z])
  g.time = until
  extract(g, 0.05)
  assert.equal(g.relic, null)
})
test('The team pays for a prerequisite, then its child. Every advanced deployment costs personal lumen and salvage only refunds half', () => {
  const g = new Game(5, false),
    p = g.add(0, 'Vigil')
  const team = g.teams[0]
  team.commander = p.id
  team.funds = 500
  const start = (kind) => g.command(p, { type: 'act', kind, x: 0, z: 0 })
  const equip = () => g.command(p, { type: 'kit', k: 3 })
  assert.match(start('wings'), /Overcharge/)
  assert.equal(start('power'), undefined)
  assert.match(start('wings'), /busy/)
  assert.equal(team.funds, 500 - tech.power.cost)
  g.capture(tech.power.seconds)
  assert.equal(start('wings'), undefined)
  assert.match(equip(), /Recon optics/)
  g.capture(tech.wings.seconds)
  assert.equal(classCost(p, 3), 24)
  p.lumen = 40
  const money = p.lumen
  assert.equal(equip(), undefined)
  assert.equal(p.lumen, money - 24)
  assert.equal(p.k, 3)
  team.reclaim = true
  p.safe = 0
  g.damage(p, 1000)
  assert.equal(p.lumen, money - 12)
  assert.equal(p.paid, 0)
  assert.equal(classCost(p, 3), 24)
  assert.match(equip(), /respawn/)
  g.spawn(p)
  assert.equal(p.k, 0)
  assert.equal(equip(), undefined)
  assert.equal(p.k, 3)
  assert.equal(p.lumen, money - 36)
  p.safe = 0
  g.damage(p, 1000)
  assert.equal(p.lumen, money - 24)
  p.lumen = 0
  g.spawn(p)
  assert.match(equip(), /24 personal/)
})
test('Luna climbs, dives, and lands. Behemoths cannot take the vent route', () => {
  const g = new Game(5, false)
  const p = g.add(1, 'Silk')
  g.teams[1].wings = true
  p.lumen = 60
  g.command(p, { type: 'kit', k: 3 })
  step(g, 4.5)
  p.input = { skill: true }
  step(g, 1)
  assert(p.y > 4 && p.flight > 4)
  p.pitch = -1.1
  step(g, 1)
  assert(p.ground)
  p.pitch = 0.6
  step(g, 1)
  assert(p.y > 4)
  step(g, 5)
  assert.equal(p.y, 0)
  g.teams[1].mantle = true
  p.lumen = 48
  g.command(p, { type: 'kit', k: 4 })
  step(g, 7)
  assert.equal(role(p).name, 'Behemoth')
  const v = g.map.vents[0]
  p.x = v.x
  p.z = v.z
  assert.equal(inDuct(g.map, p), false)
  assert(obstacles(g.map, p).includes(v))
})
test('Echo sight expires, Dome shield halves damage, and Earthbreak slows only nearby enemies', () => {
  const g = new Game(5, false)
  const p = g.add(0, 'Vigil'),
    b = g.add(1, 'Shell')
  p.lumen = b.lumen = 60
  Object.assign(g.teams[0], { wings: true, mantle: true })
  g.teams[1].mantle = true
  g.command(p, { type: 'kit', k: 3, u: 3 })
  g.command(b, { type: 'kit', k: 4 })
  step(g, 7)
  Object.assign(b, { x: p.x + 15, z: p.z })
  p.input.skill = true
  g.tickPlayer(p, 1 / 30)
  assert.equal(b.marked, 6)
  step(g, 7)
  assert.equal(b.marked, 0)
  p.lumen = 56
  g.command(p, { type: 'kit', k: 4, u: 4 })
  p.cd = 0
  p.input.skill = true
  g.tickPlayer(p, 1 / 30)
  const hp = p.hp
  g.damage(p, 40)
  assert.equal(p.hp, hp - 20)
  Object.assign(b, { x: p.x + 1, z: p.z })
  b.input.skill = true
  g.tickPlayer(b, 1 / 30)
  assert.equal(p.slow, 3)
  assert.equal(b.slow, 0)
})
test('An upgraded foundry changes actual support prices. Chain damage affects one extra foe', () => {
  const g = new Game(5, false, () => 0),
    team = g.teams[0]
  team.industry = true
  assert.equal(projectCost(team, 'tap'), tech.tap.cost)
  assert.equal(projectCost(team, 'sentry'), 56)
  assert.equal(g.action(0, 'sentry', { x: -77, z: 38 }), undefined)
  assert.equal(team.funds, 28)
  const p = g.add(0, 'High'),
    a = g.add(1, 'Hatch'),
    b = g.add(1, 'Shed')
  Object.assign(a, { x: 0, z: 0, safe: 0 })
  Object.assign(b, { x: 2, z: 0, safe: 0 })
  team.sunder = true
  g.strike(a, 100, p)
  assert.equal(a.max - a.hp, 100)
  assert.equal(b.max - b.hp, 25)
  assert(g.events.some((e) => e[0] === 'arc'))
})
test('Skitter can perch, hold position and dive off a wall. Heavier forms fall', () => {
  const g = new Game(5, false)
  const p = g.add(1, 'Fang')
  Object.assign(p, { x: -55.32, z: 10.625, yaw: -Math.PI / 2, input: { climb: true } })
  step(g, 1.5)
  assert.equal(p.cling, 3)
  assert(p.y > 4)
  p.pitch = -0.8
  p.input.skill = true
  g.tick(1 / 30)
  assert(!p.cling && p.vy < 0 && p.x < -55.9)
  step(g, 1)
  assert(p.ground)
  Object.assign(p, { x: -55.32, z: 10.625, k: 1, y: 1.5, ground: false, input: { climb: true } })
  step(g, 1)
  assert.equal(p.y, 0)
})
test('Brood spit has travel time, strikes cover, and can be dodged', () => {
  for (const k of [2, 3]) {
    for (const scenario of ['hit', 'dodge', 'wall']) {
      const g = new Game(5, false),
        p = g.add(1, 'Hatch'),
        target = g.add(0, 'Keeper')
      Object.assign(p, { x: -5, y: 0, z: -26, yaw: Math.PI / 2, pitch: 0, k, ammo: 8 })
      Object.assign(target, { x: 6, y: 0, z: -26, safe: 0 })
      if (scenario === 'wall') g.map.walls.push({ x: 0, z: -26, w: 0.13, h: 3, d: 4 })
      g.fire(p)
      assert.equal(g.spores.length, 1)
      assert(!g.events.some((e) => e[0] === 'shot'))
      step(g, 0.15)
      assert.equal(target.hp, target.max)
      if (scenario === 'dodge') target.z += 2
      step(g, 1.2)
      assert.equal(target.hp < target.max, scenario === 'hit')
      assert.equal(g.spores.length, 0)
      assert(g.events.some((e) => e[0] === 'splat'))
    }
  }
})
