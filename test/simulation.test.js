import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../server/game.js'
import {
  arena,
  dist,
  inBox,
  kits,
  brood,
  eyeHeight,
  move,
  roundTime,
  tech,
  spotted,
  behindWall,
  teamIncome,
  personalIncome,
} from '../public/world.js'

const step = (g, n) => {
  for (let i = 0; i < n; i++) g.tick(1 / 30)
}
const commander = (g, t = 0) => {
  const p = g.add(t, 'Player ' + t)
  assert.equal(g.command(p, { type: 'command' }), undefined)
  return p
}
test('team cap, hot join, exclusive commander, and AI backfill', () => {
  const g = new Game(5)
  const one = commander(g)
  const two = g.add(0, 'Other')
  assert.match(g.command(two, { type: 'command' }), /occupied/)
  assert.equal(g.players.length, 10)
  g.add(0, 'Three')
  g.add(0, 'Four')
  g.add(0, 'Five')
  assert.equal(g.add(0, 'Six'), undefined)
  g.remove(one)
  assert.equal(g.count(0), 5)
  assert.equal(g.count(0, true), 4)
  assert.equal(g.teams[0].commander, 0)
  assert.equal(g.command(two, { type: 'command' }), undefined)
  assert.equal(g.teams[0].commander, two.id)
})

test('orders are team scoped, expire, and can target a subset', () => {
  const g = new Game(5)
  const c = commander(g)
  const [target, other] = g.players.filter((q) => q.t === 0 && q.bot)
  const enemy = g.players.find((q) => q.t === 1)
  const order = { type: 'act', kind: 'order', x: 0, z: 0, ids: [target.id, enemy.id] }
  assert.match(g.command(other, order), /command/)
  g.command(c, order)
  assert.ok(target.order)
  assert.ok(!other.order && !enemy.order)
  step(g, 8)
  assert.ok(target.path?.length)
  g.time = 29
  step(g, 1)
  assert.equal(target.order, null)
})
test('placement, lumen, research, healing and storm cooldowns', () => {
  const g = new Game(5, false, () => 0)
  const c = commander(g),
    f = g.teams[0]
  const act = (kind, x, z) => g.command(c, { type: 'act', kind, x, z })
  assert.match(act('well', 37, -38), /closer/)
  assert.match(act('well', 0, 0), /occupied/)
  assert.match(act('well', -52, 8), /obstructed/)
  assert.match(act('well', NaN, 0), /Outside/)
  assert.equal(f.funds, 84)
  assert.equal(act('well', -77, 38), undefined)
  assert.equal(f.funds, 84 - tech.well.cost)
  assert.match(act('armor', 0, 0), /lumen/)
  f.funds = 500
  act('armor', 0, 0)
  assert.equal(c.max, kits[0].hp)
  assert.match(act('power', 0, 0), /busy/)
  step(g, tech.armor.seconds * 30 + 2)
  assert.equal(c.max, kits[0].hp + 35)
  assert.match(act('armor', 0, 0), /Unavailable/)
  c.hp = 5
  act('surge', c.x, c.z)
  assert.equal(c.hp, 105)
  const enemy = g.add(1, 'Test')
  Object.assign(enemy, { safe: 0, x: 0, z: 0 })
  act('storm', 0, 0)
  assert.match(act('storm', 0, 0), /Unavailable/)
  step(g, 91)
  assert.equal(enemy.hp, 0)
  assert.equal(c.deaths, 0)
})
test('captures neutralize first, reward players and leave the enemy core intact', () => {
  const g = new Game(5, false)
  const a = g.add(0, 'A'),
    b = g.add(0, 'B')
  g.nextAI = Infinity
  const [n, m] = g.points
  Object.assign(a, { x: n.x, z: n.z })
  Object.assign(b, { x: m.x, z: m.z })
  step(g, 153)
  assert.equal(n.owner, 0)
  assert.equal(m.owner, 0)
  assert.equal(a.caps, 1)
  assert.equal(b.caps, 1)
  assert.equal(g.cores[1].hp, g.cores[1].max)
  assert.equal(a.lumen, 7)
  assert.equal(g.cores[0].hp, g.cores[0].max)
  const e = g.add(1, 'Test')
  Object.assign(e, { x: n.x, z: n.z })
  step(g, 10)
  assert.equal(n.value, -1)
  assert.ok(n.contested)
  a.z = 0
  step(g, 154)
  assert.equal(n.owner, -1)
  step(g, 151)
  assert.equal(n.owner, 1)
  assert.equal(e.caps, 1)
})
test('suits, combat, cover and automatic reload are simulated on server', () => {
  const g = new Game(5, false)
  const a = g.add(0, 'A'),
    b = g.add(1, 'B')
  for (const p of [a, b]) Object.assign(p, { safe: 0, z: -4, yaw: Math.PI / 2, pitch: -0.12 })
  a.x = 3
  b.x = 16
  a.input.fire = true
  step(g, 8)
  assert.equal(b.hp, b.max)
  a.x = 13.5
  a.pitch = Math.atan2(eyeHeight(g.map, b) - eyeHeight(g.map, a), b.x - a.x)
  step(g, 45)
  assert.ok(b.dead > 0)
  assert.equal(a.kills, 1)
  b.lumen = 12
  assert.match(g.command(b, { type: 'kit', k: 2 }), /respawn/)
  step(g, 244)
  assert.equal(b.k, 0)
  assert.equal(g.command(b, { type: 'kit', k: 2 }), undefined)
  step(g, 75)
  assert.equal(b.k, 2)
  assert.equal(b.hp, brood[2].hp)
  a.ammo = 1
  step(g, 6)
  assert.ok(a.reload > 0)
  a.input.fire = false
  step(g, 60)
  assert.equal(a.ammo, kits[0].mag)
  b.hp = 20
  b.input.skill = true
  step(g, 1)
  assert.ok(b.hp >= 90 && b.cd > 0)
})
test('build a forward spawn and use it on death', () => {
  const g = new Game(5, false, () => 0)
  const p = g.add(0, 'Player')
  g.teams[0].funds = 100
  assert.equal(g.action(0, 'gate', { x: -77, z: 38 }), undefined)
  const gate = g.buildings.at(-1)
  p.safe = 0
  g.damage(p, 200)
  step(g, 246)
  assert.ok(p.hp > 0 && dist(p, gate) < 6)
})
test('collision blocks high cover and allows jumping low rails', () => {
  const map = arena()
  const p = { t: 0, x: 3, y: 0, z: -4, ground: true, vy: 0, k: 0, yaw: Math.PI / 2, dash: 0, input: { f: 1 } }
  for (let i = 0; i < 30; i++) move(map, p, 1 / 30)
  assert.ok(p.x < 6 * map.s)
  Object.assign(p, { x: 38.5, z: 7.5, input: { f: 1, jump: true } })
  for (let i = 0; i < 24; i++) {
    move(map, p, 1 / 30)
    p.input.jump = false
  }
  assert.ok(p.ground && p.y === 1.15 && p.x > 41)
})
test('win by core destruction, restart and time limit tiebreak', () => {
  const g = new Game(5, false)
  const p = commander(g)
  g.damage(g.cores[1], 1e5)
  step(g, 1)
  assert.equal(g.end.winner, 0)
  step(g, 452)
  assert.equal(g.round, 2)
  assert.equal(g.end, null)
  assert.equal(g.teams[0].commander, 0)
  assert.equal(p.hp, p.max)
  g.time = roundTime
  g.teams[1].score = 42
  step(g, 1)
  assert.equal(g.end.winner, 1)
  assert.ok(g.end.timeout)
})
for (const size of [5]) {
  test(size + 'v' + size + ' bots navigate and capture', () => {
    const g = new Game(size)
    step(g, 30 * 90)
    assert.ok(g.players.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)))
    assert.ok(
      g.players.filter((p) => p.hp).every((p) => !g.map.solids.some((b) => inBox(b, p.x, p.z) && b.h > p.y)),
    )
    assert.ok(g.teams.some((t) => t.score > 0))
    assert.ok(g.players.some((p) => p.kills > 0))
  })
}

test('only Brood can cross a vent, and both navigation graphs account for this', () => {
  const g = new Game(5, false)
  const start = { x: -26, z: 7.5 },
    finish = { x: -15, z: 7.5 }
  const direct = g.routes[1](start, finish),
    detour = g.routes[0](start, finish)
  assert.equal(direct.length, 1)
  assert.ok(detour.length > 1)
  const pilots = [g.add(0, 'A'), g.add(1, 'B')]
  for (const p of pilots) Object.assign(p, start, { input: { f: 1 }, yaw: Math.PI / 2 })
  step(g, 11)
  assert.ok(pilots[0].x < -23.75)
  assert.ok(eyeHeight(g.map, pilots[1]) < 1)
  step(g, 24)
  assert.ok(pilots[1].x < -23.75)
  pilots[1].input.climb = true
  step(g, 47)
  assert.ok(pilots[1].x > -18.75)
  assert.equal(eyeHeight(g.map, pilots[1]), 0.5)
})
test('talons need range and facing, restore health, and consume no ammunition', () => {
  const g = new Game(5, false),
    human = g.add(0, 'A'),
    beast = g.add(1, 'B')
  Object.assign(human, { x: 0, z: 0, safe: 0 })
  Object.assign(beast, { x: -4, z: 0, safe: 0, yaw: Math.PI / 2, hp: 50 })
  g.fire(beast)
  assert.equal(human.hp, human.max)
  beast.x = -2
  beast.yaw = -Math.PI / 2
  g.fire(beast)
  assert.equal(human.hp, human.max)
  beast.yaw = Math.PI / 2
  g.fire(beast)
  assert.equal(human.hp, human.max - brood[0].damage)
  assert.ok(beast.hp > 50)
  assert.equal(beast.ammo, 1)
})
test('Brood commander can steal health with siphon', () => {
  const g = new Game(5, false),
    h = g.add(0, 'A'),
    b = commander(g, 1)
  Object.assign(h, { x: 0, z: 0, safe: 0 })
  Object.assign(b, { x: 0, z: 1, hp: 20 })
  g.command(b, { type: 'act', kind: 'surge', x: 0, z: 0 })
  assert.equal(h.hp, h.max - 35)
  assert.equal(b.hp, 85)
})

test('every well can be linked, built, repaired, raided and retaken', () => {
  const g = new Game(5, false)
  g.nextAI = Infinity
  const a = g.add(0, 'Eve'),
    b = g.add(1, 'Talon'),
    team = g.teams[0]
  team.funds = 200
  assert.equal(g.points.map((n) => n.id).join(''), 'ABCDE')
  for (const n of g.points) {
    assert.match(g.action(0, 'tap', n), /linked/)
    Object.assign(a, { x: n.x, z: n.z, input: { work: false } })
    step(g, 155)
    assert.equal(n.owner, 0)
    assert.equal(team.rigs, 0)
    assert.equal(g.action(0, 'tap', n), undefined)
    assert.match(g.action(0, 'tap', n), /occupied/)
    const rig = g.buildings.at(-1)
    step(g, 75)
    assert.equal(n.rig, 'building')
    a.input.work = true
    step(g, 80)
    assert.equal(n.rig, 'online')
    assert.equal(team.rigs, 1)
    g.damage(rig, 150)
    const hp = rig.hp,
      funds = team.funds,
      wallet = a.lumen
    step(g, 30)
    assert.ok(rig.hp > hp)
    assert.ok(Math.abs(team.funds - funds - teamIncome(1)) < 0.001)
    assert.ok(Math.abs(a.lumen - wallet - personalIncome(1)) < 0.001)
    a.x = 0
    a.z = -8
    Object.assign(b, { x: n.x, z: n.z })
    step(g, 320)
    assert.equal(n.owner, 0)
    g.damage(rig, 9999)
    step(g, 320)
    assert.equal(n.owner, 1)
    assert.equal(team.rigs, 0)
  }
})
test('siege requires two functioning rigs and a completed upgrade, then weakens only the opposing base', () => {
  const g = new Game(5, false),
    t = g.teams[0]
  g.nextAI = Infinity
  t.funds = 500
  assert.match(g.action(0, 'breach'), /upgrade/)
  g.action(0, 'armor')
  step(g, tech.armor.seconds * 30 + 10)
  assert.match(g.action(0, 'breach'), /two/)
  for (const n of g.points.slice(0, 2)) {
    n.owner = 0
    g.action(0, 'tap', n)
  }
  step(g, 245)
  t.funds = tech.breach.cost
  assert.equal(g.action(0, 'breach'), undefined)
  assert.equal(t.breach, false)
  step(g, tech.breach.seconds * 30 + 5)
  assert.equal(t.breach, true)
  for (const core of g.cores) g.damage(core, 100)
  assert.equal(g.cores[0].hp, g.cores[0].max - 10)
  assert.equal(g.cores[1].hp, g.cores[1].max - 78)
})
test('personal purchases cost lumen, respect location and combat, and are lost at death', () => {
  const g = new Game(5, false)
  const a = g.add(0, 'V'),
    b = g.add(1, 'B')
  a.lumen = b.lumen = 18
  const buy = (p, gear) => g.command(p, { type: 'buy', gear })
  assert.match(buy(a, 'jump'), /Plating/)
  a.x = 5
  assert.match(buy(a, 'capacitor'), /Armory/)
  b.x = 5
  b.hurt = 2
  assert.match(buy(b, 'leech'), /combat/)
  b.hurt = 0
  assert.equal(buy(b, 'leech'), undefined)
  a.x = g.cores[0].x + g.cores[0].dx * 5
  assert.equal(buy(a, 'capacitor'), undefined)
  assert.equal(a.ammo, 45)
  assert.equal(a.lumen, 4)
  assert.equal(g.teams[0].funds, 84)
  assert.match(buy(a, 'capacitor'), /one/i)
  a.safe = 0
  g.damage(a, 500, b)
  assert.equal(a.lost, 14)
  assert.equal(a.lumen, 4)
  assert.equal(a.gear, null)
  step(g, 230)
  assert.equal(a.hp, 0)
  step(g, 14)
  assert.equal(a.ammo, 30)
  assert.match(buy(a, 'capacitor'), /lumen/)
})

test('scouting exposes contacts through open doors and hides them behind a wall', () => {
  const map = arena()
  const walls = map.walls.filter((b) => b.kind === 'wall')
  const scout = { x: -22, z: -5, t: 0, hp: 100 }
  const target = { x: -12, z: -5, t: 1, hp: 100 }
  assert.equal(spotted(map, [scout], target), true)
  assert.equal(behindWall(walls, scout, target, 1), false)
  scout.z = target.z = 0
  assert.equal(spotted(map, [scout], target), false)
  assert.equal(behindWall(walls, scout, target, 1), true)
  assert.equal(spotted(map, [], { ...target, kind: 'core' }), true)
  assert.equal(spotted(map, [{ ...scout, hp: 0 }], target), false)
})

test('a human first spawn is on clear ground and within refit distance on Kestrel Station', () => {
  for (const size of [5]) {
    const g = new Game(size, false)
    for (let t = 0; t < 2; t++)
      for (let i = 0; i < 5; i++) {
        const p = g.add(t, 'Recruit ' + i)
        assert.ok(!g.map.human.some((b) => inBox(b, p.x, p.z, 0.42)))
        assert.ok(dist(p, g.cores[t]) < 10)
        assert.ok(!g.players.some((q) => p !== q && dist(p, q) < 1))
      }
  }
})
