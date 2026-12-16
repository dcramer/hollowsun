import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { travel, poolDepth, mixAt, footfall, stepMix } from '../public/acoustics.js'
import { arena, setPassages } from '../public/world.js'
import { cues } from '../public/sound/cues.js'

test('Steps follow alternating planted feet and preserve quiet ambushes', () => {
  const p = { x: 0, z: 0, t: 0, id: 1, ground: true, hp: 100, walk: 3 }
  const q = { ...p, id: 2, x: 1, t: 1, k: 0 }
  const track = { next: 0 }
  assert.equal(footfall(track, q, p, 0, 0.1), 1)
  assert.equal(track.side, 1)
  assert.equal(footfall(track, q, p, 0.2, 3), 0)
  assert.equal(footfall(track, q, p, 0.3, 3.2), 1)
  assert.equal(track.side, -1)
  for (const flag of ['ambush', 'hidden', 'cling', 'flight', 'dash'])
    assert.equal(footfall(track, { ...q, [flag]: 1 }, p, 1, 0), 0)
  assert.equal(footfall(track, { ...q, ground: false }, p, 1, 0), 0)
  assert.equal(footfall(track, { ...q, crouch: 1, x: 2 }, p, 1, 0), 0)
  const low = footfall(track, { ...q, crouch: 1 }, p, 1, 0)
  assert(low > 0 && low < 0.2)
  assert.equal(footfall(track, q, p, 2, null), 1)
  assert.equal(footfall(track, q, p, 2.01, null), 0)
  assert.equal(footfall(track, p, p, 3, 3.1), 1)
  assert.equal(footfall(track, p, p, 3.2, 3.2), 1)
})

test('Personal footstep volume leaves enemies audible and water replaces stone', () => {
  const p = { x: -54, z: 0, id: 2, t: 0, walk: 4.33 }
  const own = stepMix(p, p, 1, false)
  const wet = stepMix({ ...p, x: 0 }, p, 1, false)
  assert(own.dry < 0.07 && own.dry > 0.025)
  assert.equal(own.wet, 0)
  assert(wet.wet > 0 && Math.hypot(wet.dry, wet.wet) < own.dry)
  const off = stepMix({ ...p, x: 0 }, p, 1, true, 0)
  assert.equal(off.dry + off.wet, 0)
  const foe = { ...p, id: 1, t: 1, k: 0 }
  assert.deepEqual(stepMix(foe, p, 1, false, 0), stepMix(foe, p, 1, false, 1))
  assert(stepMix(foe, p, 1, false, 0).dry > own.dry)
  assert(stepMix({ ...p, id: 3 }, p, 1, false).dry < own.dry)
})

test('A closed gate muffles the source and opening it restores high frequencies', () => {
  const map = arena()
  for (const gate of map.seals) {
    setPassages(map, 0)
    const offset = gate.axis ? 'z' : 'x'
    const a = { ...gate, [offset]: gate[offset] - 3.25, yaw: 0 },
      b = { ...gate, [offset]: gate[offset] + 3.25 }
    const closed = travel(map, a, b)
    setPassages(map, 2)
    const open = travel(map, a, b)
    assert(closed.gain < open.gain * 0.3)
    assert(closed.cutoff < open.cutoff * 0.2)
    assert.equal(closed.delay, open.delay)
  }
})

test('Foley tracks the listener and attenuates with range and behind the player', () => {
  const map = arena()
  const at = { x: 0, z: 0, yaw: 0 },
    source = { x: 2, z: 0 }
  const right = travel(map, at, source)
  assert(right.pan > 0.8)
  assert(travel(map, { ...at, yaw: Math.PI }, source).pan < -0.8)
  assert(travel(map, at, { x: 4, z: 0 }).gain < right.gain)
  assert(travel(map, at, { x: 0, z: 2 }).cutoff < travel(map, at, { x: 0, z: -2 }).cutoff)
})

test('Water, hive, tension and music follow the listener and round state', () => {
  const map = arena()
  const p = { ...map.points[1], hp: 100 }
  assert.equal(poolDepth(p), 1)
  assert.equal(poolDepth({ ...p, y: 1 }), 0)
  assert.equal(poolDepth(map.bases[0]), 0)
  const hall = mixAt(map, p, {}, false, 0)
  const siege = mixAt(map, p, { phase: 2 }, false, 1)
  const cistern = mixAt(map, map.points[0], {}, false, 0)
  assert(cistern.cistern > hall.cistern)
  assert(siege.siege > hall.siege)
  assert(mixAt(map, p, { end: 1 }, false, 1).siege === 0)
  assert(mixAt(map, map.bases[1], {}, false, 0).hive > hall.hive)
  assert(hall.voices > mixAt(map, map.bases[0], {}, false, 0).voices)
})

test('All encoded field cues fit, with clean tails, space between samples and headroom', () => {
  const bank = readFileSync(new URL('../public/sound/field.wav', import.meta.url))
  assert.equal(bank.toString('ascii', 8, 12), 'WAVE')
  assert.equal(bank.readUInt16LE(22), 1)
  const rate = bank.readUInt32LE(24)
  const samples = new Int16Array(bank.buffer, bank.byteOffset + 44, (bank.byteLength - 44) / 2)
  let previous = -1
  for (const [name, [offset, duration]] of Object.entries(cues)) {
    assert(offset > previous)
    previous = offset + duration
    const first = Math.round(offset * rate)
    const end = Math.round(previous * rate)
    assert(end <= samples.length, name)
    let peak = 0
    for (let i = first; i < end; i++) peak = Math.max(peak, Math.abs(samples[i]))
    assert(peak > 8000 && peak < 32767, name)
    assert(Math.abs(samples[end - 1]) < 50, name)
  }
  for (let i = 0; i < 5; i++) for (const sound of ['cry', 'report']) assert(cues[sound + i])
})
