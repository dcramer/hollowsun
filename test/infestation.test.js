import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { extendColony } from '../server/ai.js'
import { charge, cell, rooted, darkness } from '../public/scouting.js'
import { arena, move } from '../public/world.js'
import { flood, energize } from '../public/power.js'
import { probeVolume, layers } from '../public/probes.js'
import anatomy from '../public/art/colony.js'

function at(g, time) {
  g.time = time
  g.infestation.update(g, 0)
}
function plant(g, kind, pos) {
  assert.equal(g.action(1, kind, pos), undefined)
  const b = g.buildings.at(-1)
  Object.assign(b, { build: 0, h: b.fullHeight, hp: b.max })
  at(g, g.time)
  return b
}
function fixture() {
  const g = new Game(5, false, () => 0)
  const n = g.points[1]
  Object.assign(n, { owner: 1, value: 1, rig: 'online' })
  const root = plant(g, 'tap', n)
  return { g, n, root }
}
test('Growth travels along passages, requires research for long reach and resets each round', () => {
  const { g, n } = fixture(),
    map = g.map,
    edge = { x: 0, z: -10 }
  assert.equal(charge(map, edge), 0)
  const outer = flood(map, n).find(([, d]) => d >= 17)[0]
  at(g, 10)
  assert(charge(map, edge) < -0.24)
  at(g, 100)
  assert.equal(map.sap[outer], 0)
  g.teams[1].industry = true
  at(g, 100)
  assert.equal(map.sap[outer], 0)
  at(g, 119)
  assert(map.sap[outer] > 0.9)
  assert(darkness(map, n) > 0.9)
  g.reset()
  assert.equal(charge(map, edge), 0)
  assert(charge(map, g.cores[1]) < -0.8)
})
test('A closed gate and wall stop the mat and a newly open path grows from the mouth', () => {
  const { g, n } = fixture(),
    m = g.map
  const wall = { x: 3.1, z: 0, w: 0.4, d: 39, h: 9, kind: 'seal' }
  m.walls.push(wall)
  m.phase++
  const p = { x: 6.2, z: 0 }
  at(g, 57)
  assert.equal(charge(m, p), 0)
  m.walls.pop()
  m.phase++
  at(g, 57.1)
  assert.equal(charge(m, p), 0)
  at(g, 76)
  assert(charge(m, p) < -0.7)
  m.vents.push({ ...wall, kind: 'vent', h: 0.6 })
  m.phase++
  assert(!flood(m, n).some(([i]) => i === cell(m, p)))
})
test('Cysts relay a living supply. Cutting its sole link interrupts a chain then the ground dies back', () => {
  const { g, n } = fixture(),
    p = { x: -4, z: -19 },
    anchor = { x: 0, z: -11 }
  at(g, 15)
  assert.match(g.action(1, 'runner', p), /living/)
  assert.match(g.action(0, 'runner', anchor), /Unknown/)
  const funds = g.teams[1].funds
  const cyst = plant(g, 'runner', anchor)
  assert.equal(g.teams[1].funds, funds - 14)
  assert.equal(charge(g.map, p), 0)
  at(g, 32)
  const middle = plant(g, 'runner', { x: -4, z: -11 })
  at(g, 48)
  const relay = plant(g, 'runner', p)
  at(g, 64)
  assert(!relay.offline)
  g.buildings = g.buildings.filter((b) => b !== cyst)
  at(g, 65)
  assert(middle.offline && relay.offline)
  assert(!rooted(g.map, { ...p, t: 1, ground: true, y: 0 }))
  assert(charge(g.map, p) < -0.3)
  assert.equal(g.map.sap[cell(g.map, p)], 0)
  at(g, 126)
  assert.equal(charge(g.map, p), 0)
  assert(charge(g.map, n) < -0.9)
})
test('Losing a Root leaves shade for up to a minute. An AI commander can extend it while fed', () => {
  const { g, n } = fixture()
  at(g, 20)
  g.points[4].owner = 1 // Attack Coolant from Fusion instead of extending from Dock B towards Launch.
  assert(extendColony(g))
  const cyst = g.buildings.at(-1)
  assert.equal(cyst.kind, 'runner')
  n.rig = null
  at(g, 20.1)
  assert(cyst.offline)
  assert(charge(g.map, n) < -0.9)
  at(g, 65)
  assert(charge(g.map, n) < -0.1 && charge(g.map, n) > -0.91)
  at(g, 80.2)
  assert.equal(charge(g.map, n), 0)
})
test('Optional field purge is interrupted on damage, clears locally and regrows from the edge', () => {
  const { g } = fixture()
  at(g, 18)
  const p = g.add(0, 'Worker')
  Object.assign(p, { x: -3, z: 0, y: 0, walk: 0, safe: 0, input: { work: true } })
  const run = (count) => {
    for (let i = 0; i < count; i++) g.tick(1 / 30)
  }
  run(24)
  assert(p.purge > 0.45)
  g.damage(p, 4)
  run(1)
  assert.equal(p.purge, 0)
  run(61)
  assert.equal(charge(g.map, p), 0)
  assert(g.events.some((e) => e[4] === 'purge'))
  assert(charge(g.map, { x: 5, z: 0 }) < -0.35)
  const time = g.time
  at(g, time + 17)
  assert(charge(g.map, { x: 1, z: 0 }) < -0.15)
  assert.equal(charge(g.map, p), 0)
  at(g, time + 26)
  assert(charge(g.map, p) < -0.7)
})
test('Only grounded marines lose up to eight percent travel speed on infested ground', () => {
  const { g } = fixture()
  at(g, 18)
  const p = g.add(0, 'Scout')
  function speed(t, wet) {
    const q = { ...p, t, x: 3, z: 0, y: 0, ground: true, input: { f: 1 } }
    move(wet ? g.map : { ...g.map, voltage: null }, q, 1 / 30)
    return Math.abs(q.vz)
  }
  assert(Math.abs(speed(0, true) / speed(0, false) - 0.92) < 0.001)
  assert.equal(speed(1, true), speed(1, false))
})
test('The replicated map reconstructs the authoritative field but conceals unscouted colonies', () => {
  const { g, n } = fixture()
  at(g, 16)
  const p = g.add(0, 'Scout')
  const survey = g.surveys[0]
  const frame = () => survey.frame(g, g.snapshot())
  const client = arena()
  let msg = frame()
  assert.equal(msg.infestation, '')
  Object.assign(p, { x: 3, z: 0 })
  at(g, 17)
  msg = frame()
  energize(client, msg.light, msg.faults, msg.infestation)
  assert.deepEqual(charge(client, n), charge(g.map, n))
  assert.equal(charge(client, g.cores[1]), 0)
  const brood = g.surveys[1].frame(g, g.snapshot())
  energize(client, brood.light, brood.faults, brood.infestation)
  assert.deepEqual(client.voltage, g.map.voltage)
  assert.deepEqual(client.sap, g.map.sap)
})
test('Sculpted colony meshes have complete indexed triangles at both distances', () => {
  for (const name of ['comb', 'nest', 'knot', 'runner']) {
    for (const key of name === 'runner' ? [name] : [name, name + 'Far']) {
      const [n, data] = anatomy[key],
        bytes = Buffer.from(data, 'base64')
      assert(n > (key.endsWith('Far') ? 1400 : 8000))
      assert.equal((bytes.length - 9 * n) % 6, 0)
      for (let j = n * 9; j < bytes.length; j += 2) assert(bytes.readUInt16LE(j) < n)
    }
  }
})
test('Station irradiance is directional and respects solid interior walls', () => {
  const box = { w: 10, d: 10, walls: [] }
  const lamp = { x: -3, y: 4, z: 0.5, rgb: { r: 1, g: 0.5, b: 0.1 }, a: 11, b: 11, gain: 1 }
  const { bytes } = probeVolume(box, [lamp], 20, 20)
  const at = (i) => 4 * (10 * 20 + i)
  assert(bytes[at(13)] > 0)
  assert(bytes[at(13) + 400 * layers * 4] < 127)
  assert(bytes[at(5) + 400 * layers * 4] > 127)
  box.walls.push({ x: 0, z: 0, h: 10, w: 1, d: 17, kind: 'wall' })
  const dark = probeVolume(box, [lamp], 20, 20)
  assert.equal(dark.bytes[at(13)], 0)
  assert.equal(bytes[at(5)], dark.bytes[at(5)])
})

test('The Brood alone sees supplying paths. Replanting a cut link rescues dormant structures', () => {
  const { g } = fixture()
  g.teams[1].funds = 500
  at(g, 15)
  const anchor = { x: 0, z: -11 }
  const cyst = plant(g, 'runner', anchor)
  at(g, 32)
  const middle = plant(g, 'runner', { x: -4, z: -11 })
  at(g, 48)
  const bloom = plant(g, 'well', { x: -10, z: -10.75 })
  at(g, 66)
  const frame = g.snapshot()
  const links = g.surveys[1].frame(g, frame).links
  assert.equal(links.length, 3)
  assert(links.some((path) => path[0] === cell(g.map, middle) && path.at(-1) === cell(g.map, bloom)))
  assert(!g.surveys[0].frame(g, frame).links)
  g.buildings = g.buildings.filter((b) => b !== cyst)
  at(g, 67)
  assert(middle.offline && bloom.offline)
  plant(g, 'runner', anchor)
  at(g, 78)
  assert(!middle.offline)
  at(g, 94)
  assert(!bloom.offline)
  assert.equal(middle.lostAt, undefined)
  g.points[1].rig = null
  at(g, 95)
  at(g, 156)
  g.tickStructures(1 / 30)
  assert(!g.buildings.includes(middle))
  assert(g.buildings.includes(bloom) && bloom.offline)
})

test('Near and distant gland meshes keep matching anchors and silhouettes', () => {
  function centres(key) {
    const [n, encoded] = anatomy[key]
    const data = Buffer.from(encoded, 'base64')
    const out = []
    let i = 0
    while (i < n) {
      if (data[9 * i + 6] !== 3 || data[9 * i + 8] !== 0) {
        i++
        continue
      }
      const start = i,
        point = [0, 0, 0]
      while (i < n && data[9 * i + 6] === 3 && data[9 * i + 8] === 0) {
        for (let j = 0; j < 3; j++) point[j] += data.readInt16LE(i * 9 + 2 * j)
        i++
      }
      out.push(point.map((v) => (v / (i - start)) * 0.0001))
    }
    return out
  }
  for (const shape of ['knot', 'comb', 'nest']) {
    const near = centres(shape),
      far = centres(shape + 'Far')
    assert(near.length >= 3)
    assert.equal(far.length, near.length)
    for (const [j, v] of near.entries()) assert(Math.hypot(...v.map((a, k) => a - far[j][k])) < 0.001)
  }
})
