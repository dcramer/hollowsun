import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../server/game.js'
import { startingLumen, roster, utilities, upgrades, quote, armoryNear } from '../public/world.js'

function die(game, p) {
  p.safe = 0
  game.damage(p, 999)
  assert.equal(p.hp, 0)
}
test('The only free deployments are a Vesper with Jet dash and a Skitter, including after round reset', () => {
  for (const t of [0, 1]) {
    const g = new Game(5, false),
      p = g.add(t, 'Player', 2, 2)
    const team = g.teams[t]
    assert.deepEqual([p.k, p.u, p.paid, p.lumen], [0, 0, 0, startingLumen])
    g.capture(90)
    assert.equal(p.lumen, startingLumen)
    for (const k of roster(t).keys())
      for (const u of t ? [0] : utilities.keys()) {
        const item = quote(p, team, k, u, g.buildings, g.map)
        if (!k && !u) assert.equal(item.cost, 0)
        else {
          assert(item.cost > startingLumen)
          assert(item.error)
          assert(g.command(p, { type: 'kit', k, u }))
        }
      }
    assert(Object.values(upgrades[t]).every((item) => item.cost > startingLumen))
    p.lumen = 0
    die(g, p)
    assert.equal(p.lost, 0)
    g.spawn(p)
    assert.deepEqual([p.k, p.u, p.lumen], [0, 0, 0])
    Object.assign(p, { form: 2, morph: 1, lumen: 60 })
    g.reset()
    assert.deepEqual([p.k, p.u, p.lumen, p.form, p.morph], [0, 0, startingLumen, 0, 0])
  }
})
test('The server checks both slots before spending and never charges twice for an unchanged slot', () => {
  const g = new Game(5, false),
    p = g.add(0, 'Keeper')
  const request = { type: 'kit', k: 1, u: 2, queue: false, cost: 30 }
  p.lumen = 29.9
  assert.match(g.command(p, request), /30 personal/)
  assert.deepEqual([p.k, p.u, p.lumen], [0, 0, 29.9])
  p.lumen = 60
  assert.match(g.command(p, { ...request, cost: 1 }), /price/)
  assert.match(g.command(p, { ...request, u: 3 }), /Recon/)
  assert.equal(g.command(p, request), undefined)
  assert.deepEqual([p.paid, p.lumen], [30, 30])
  p.ammo = 1
  assert.equal(g.command(p, { ...request, cost: 0 }), undefined)
  assert.equal(g.command(p, { ...request, u: 1, cost: 10 }), undefined)
  assert.deepEqual([p.k, p.u, p.ammo, p.paid, p.lumen], [1, 1, 1, 28, 20])
  die(g, p)
  assert.deepEqual([p.lumen, p.lost, p.form, p.morph], [20, 28, 0, 0])
  g.spawn(p)
  assert.deepEqual([p.k, p.u, p.lumen], [0, 0, 20])
})
test('Vanguard needs a reachable, completed Armory. A nearby gate, core or pending order cannot supply equipment', () => {
  const g = new Game(5, false),
    p = g.add(0, 'Quartermaster')
  const armory = g.buildings.find((b) => b.home)
  p.lumen = 60
  const order = { type: 'kit', k: 2, u: 1 }
  assert.equal(armoryNear(p, g.buildings, g.map), armory)
  assert.match(g.command(p, { ...order, queue: true }), /Spawn orders/)
  for (const change of [{ offline: true }, { build: 1 }, { hp: 0 }, { kind: 'gate' }, { x: p.x + 4.6 }]) {
    const saved = { ...armory, build: 0, offline: false }
    Object.assign(armory, change)
    assert.match(g.command(p, order), /Armory/)
    assert.match(g.command(p, { type: 'buy', gear: 'capacitor' }), /Armory/)
    Object.assign(armory, saved)
  }
  assert.equal(p.lumen, 60)
  die(g, p)
  assert.match(g.command(p, order), /respawn/)
  g.spawn(p)
  assert.deepEqual([p.k, p.u, p.lumen], [0, 0, 60])
  assert.equal(g.command(p, order), undefined)
  assert.deepEqual([p.k, p.u, p.lumen], [2, 1, 36])
})
const molt = { type: 'kit', k: 2, u: 0, cost: 12 }
function grow(g, p, n) {
  for (let i = 0; i < n; i++) {
    p.input = { f: 1, skill: true, jump: true, fire: true, work: true }
    g.tickPlayer(p, 1 / 30)
  }
}
test('Field evolution charges on entry and holds a vulnerable body still until hatching', () => {
  const g = new Game(5, false),
    p = g.add(1, 'Spitter')
  Object.assign(p, { x: 0, z: 0, lumen: 60 })
  assert.equal(g.command(p, molt), undefined)
  assert.deepEqual([p.k, p.form, p.morph, p.safe, p.lumen], [0, 2, 2.5, 0, 48])
  assert.match(g.command(p, molt), /evolving/)
  assert.match(g.fortify(p, 0), /evolving/)
  assert.match(g.command(p, { type: 'buy', gear: 'leech' }), /evolving/)
  g.damage(p, 20)
  const ratio = p.hp / p.max
  grow(g, p, 74)
  assert.deepEqual([p.k, p.x, p.z, p.y, p.cd, p.cool], [0, 0, 0, 0, 0, 0])
  grow(g, p, 1)
  assert.deepEqual([p.k, p.form, p.morph, p.hp, p.paid, p.lumen], [2, 0, 0, Math.ceil(p.max * ratio), 12, 48])
  p.hurt = 0
  assert.equal(g.command(p, { type: 'buy', gear: 'leech' }), undefined)
  g.teams[1].reclaim = true
  die(g, p)
  assert.deepEqual([p.lost, p.lumen], [13, 47])
  g.spawn(p)
  assert.deepEqual([p.k, p.u, p.gear, p.lumen], [0, 0, null, 47])
})
test('Death interrupts growth and forfeits lumen, but a late obstruction returns the cost', () => {
  const g = new Game(5, false),
    p = g.add(1, 'Fledgling')
  p.lumen = 60
  p.ground = false
  assert.match(g.command(p, molt), /solid ground/)
  p.ground = true
  p.hurt = 1
  assert.match(g.command(p, molt), /combat/)
  p.hurt = 0
  assert.equal(g.command(p, molt), undefined)
  g.map.forts.push({ x: p.x, z: p.z, w: 1, d: 1 })
  grow(g, p, 75)
  assert.deepEqual([p.k, p.lumen, p.morph], [0, 60, 0])
  assert.match(g.command(p, molt), /more space/)
  g.map.forts.pop()
  assert.equal(g.command(p, molt), undefined)
  g.damage(p, 999)
  assert.deepEqual([p.hp, p.lost, p.lumen, p.morph], [0, 12, 48, 0])
  g.spawn(p)
  assert.deepEqual([p.k, p.paid, p.lumen], [0, 0, 48])
})
test('A forward Armory needs the Drill supplying it, even after the home station is destroyed', () => {
  const g = new Game(5, false),
    p = g.add(0, 'Runner')
  const n = g.points[1]
  p.lumen = 60
  g.teams[0].funds = 350
  g.nextAI = Infinity
  g.damage(
    g.buildings.find((b) => b.home),
    999,
  )
  g.tick(1 / 30)
  const equip = (k) => g.command(p, { type: 'kit', k })
  assert.match(equip(1), /Armory/)
  Object.assign(n, { owner: 0, value: -1 })
  assert.equal(g.action(0, 'tap', n), undefined)
  const drill = g.buildings.at(-1)
  g.tickStructures(8)
  g.tick(1 / 30)
  assert.equal(g.action(0, 'well', { x: 1, z: 10 }), undefined)
  const station = g.buildings.at(-1)
  Object.assign(p, { x: station.x, z: station.z - 3 })
  assert.match(equip(1), /Armory/)
  g.tickStructures(5)
  g.tick(1 / 30)
  assert.equal(equip(1), undefined)
  g.damage(drill, 3000)
  g.tick(1 / 30)
  g.tick(1 / 30)
  assert(station.offline)
  assert.match(equip(2), /Armory/)
  assert.equal(p.k, 1)
})
test('A growing body does not claim a well. The hatched form can claim it', () => {
  const g = new Game(5, false),
    p = g.add(1, 'Hidden'),
    n = g.points[1]
  Object.assign(p, { x: n.x, z: n.z, lumen: 12 })
  assert.equal(g.command(p, molt), undefined)
  g.capture(2)
  assert.equal(n.value, 0)
  grow(g, p, 75)
  g.capture(2)
  assert(n.value > 0)
})
