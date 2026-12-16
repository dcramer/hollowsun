import assert from 'node:assert/strict'
import test from 'node:test'
import { arena, move } from '../public/world.js'
import { stepMix, stepNoise, hearingRange, footfall } from '../public/acoustics.js'
import { outlets, releaseAge, valveWaveform } from '../public/pressure.js'
import { muffledSteps } from '../server/sight.js'
import { Game } from '../server/game.js'

test('Both teams can run, walk and crouch, with distinct audible ranges and levels', () => {
  const map = arena()
  for (let i = 0; i <= 5; i++) {
    const t = +(i > 0),
      k = t ? i - 1 : 0
    const listener = { id: 2, t: 1 - t }
    const simulate = (sneak, crouch) => {
      const p = {
        x: -65,
        y: 0,
        z: 0,
        t,
        k,
        id: 1,
        yaw: Math.PI / 2,
        pitch: 0,
        hp: 125,
        ground: true,
        vy: 0,
        dash: 0,
        input: { f: 1, sprint: true, sneak, crouch },
      }
      for (let j = 0; j < 18; j++) move(map, p, 1 / 30)
      const volume = stepMix(p, listener, stepNoise(p), false)
      return { p, level: volume.dry, range: hearingRange(p) }
    }
    const run = simulate(false, false),
      walk = simulate(true, false),
      crawl = simulate(false, true)
    assert(run.p.walk > walk.p.walk && walk.p.walk > crawl.p.walk)
    assert(run.level > walk.level * 3 && walk.level > crawl.level * 2)
    assert(run.range > walk.range * 3 && walk.range > crawl.range * 2)
    assert.equal(simulate(true, true).p.walk, crawl.p.walk)
    const observer = { ...listener, x: run.p.x + walk.range + 0.2, y: 0, z: 0 }
    assert(footfall({}, run.p, observer, 0, 0.1))
    assert.equal(footfall({}, { ...walk.p, x: run.p.x }, observer, 0, 0.1), 0)
    assert.equal(stepNoise({ ...run.p, walking: true }), 1)
    assert.equal(hearingRange({ ...run.p, flight: 1 }), 0)
  }
})
test('Muffled steps never disclose an unseen runner, or play to a commander', () => {
  const g = new Game(5, false, () => 0)
  const p = g.add(0, 'Listener'),
    q = g.add(1, 'Runner')
  Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0, hp: 100 })
  Object.assign(q, { x: -5, y: 0, z: 0, hp: 100, ground: true, safe: 0, walk: 7.9 })
  const beats = new WeakMap()
  const packet = { players: [[p.id], Array(57).fill(null)] }
  const hear = () => muffledSteps(g, p, packet, beats)
  assert.deepEqual(hear(), [[-1, 1]])
  assert.deepEqual(hear(), [])
  g.time++
  q.walking = true
  q.walk = 4.25
  assert.deepEqual(hear(), [])
  q.walking = false
  q.walk = 7.9
  packet.players[1][8] = 100
  assert.deepEqual(hear(), [])
  g.time++
  packet.players[1][8] = 0
  g.teams[0].commander = p.id
  assert.deepEqual(hear(), [])
})
test('Pressure follows match time without proximity, role or phase triggers', () => {
  const map = arena()
  const ports = outlets(map)
  assert.equal(ports.length, map.vents.length * 2 + 4)
  map.phase = 2
  const restarted = outlets(map)
  for (const [i, port] of ports.entries()) {
    let releases = 0
    for (let time = 0; time < 180; time += 0.125) {
      const age = releaseAge(port, time)
      assert.equal(age, releaseAge(restarted[i], time))
      if (age >= 0 && age < 0.125) releases++
      if (age >= 0 && age < 3.8) {
        const other = ports[i ^ 1]
        assert.equal(releaseAge(other, time), Infinity)
      }
    }
    assert(releases >= 3 && releases <= 8)
  }
  const wave = valveWaveform(48000)
  let peak = 0
  for (const value of wave) peak = Math.max(Math.abs(value), peak)
  assert(peak > 0.18 && peak < 0.9)
  assert(Math.abs(wave.at(-1)) < 0.004)
})
