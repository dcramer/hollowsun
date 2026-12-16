import test from 'node:test'
import assert from 'node:assert/strict'
import { Prediction } from '../public/prediction.js'
import { move, arena } from '../public/world.js'
const start = () => ({
  x: -65,
  y: 0,
  z: 0,
  ground: true,
  vy: 0,
  dash: 0,
  yaw: Math.PI / 2,
  pitch: 0,
  t: 0,
  k: 0,
  input: { f: 1 },
})

test('Traction, fall and braking are consistent at 30, 60 and 144 Hz', () => {
  const map = arena(),
    ends = []
  for (const rate of [30, 60, 144]) {
    const p = start()
    for (let j = 0; j < rate; j++) {
      p.input = { f: +(j < rate * 0.5), jump: j === 0 }
      move(map, p, 1 / rate)
      if (j === rate / 3 - 1) assert(p.y > 1.34 && p.y < 1.38)
    }
    assert(p.ground && p.walk < 0.05)
    ends.push(p.x)
  }
  assert(Math.max(...ends) - Math.min(...ends) < 0.025)
})
test('A buffered landing jump, one midair mantle jump and a ledge jump have separate eligibility', () => {
  const map = arena()
  const p = { ...start(), y: 0.21, vy: -4, ground: false, input: { jump: true } }
  move(map, p, 1 / 30)
  assert(!p.ground && p.vy < 0)
  p.input = {}
  for (let i = 0; i < 2; i++) move(map, p, 1 / 30)
  assert(p.vy > 6.4 && !p.buffer)
  p.input = { jump: true }
  p.gear = 'jump'
  move(map, p, 1 / 15)
  assert(p.doubled && p.vy > 6)
  move(map, p, 1 / 30)
  assert(p.vy < 7)
  const ledge = { ...start(), ground: false, grace: 0.061, y: 0.7, input: { jump: true } }
  move(map, ledge, 1 / 30)
  assert(!ledge.ground && ledge.vy > 7)
})
test('Reconciliation replays unacknowledged movement and a single jump under 100 ms of delay', () => {
  const sim = start(),
    map = arena(),
    prediction = new Prediction()
  const pending = []
  let p = start()
  for (let i = 1; i <= 32; i++) {
    const sample = { f: +(i < 23), r: +(i > 12 && i < 19), jump: i === 9 }
    sim.input = sample
    sim.seq = i
    move(map, sim, 1 / 30)
    pending.push({ ...sim })
    if (sample.jump) prediction.jump = i
    prediction.advance(map, p, sample, i, 1 / 30)
    if (i <= 3) continue
    const state = pending.shift()
    prediction.reconcile(map, state, p)
    assert(Math.abs(state.x - sim.x) < 1e-6 && Math.abs(state.y - sim.y) < 1e-6)
    assert(Math.abs(state.z - sim.z) < 1e-6)
    assert.equal(prediction.frames.length, 3)
    p = state
  }
})

import { eyeHeight, hitHeight } from '../public/world.js'
import { bodyEntry } from '../server/rounds.js'
test('Ground crouch lowers viewpoint and shot volume for all bodies and slows even a sprint', () => {
  const map = arena()
  for (let i = 0; i < 6; i++) {
    const p = { ...start(), t: +(i > 0), k: i ? i - 1 : 0, input: { crouch: true, sprint: true, f: 1 } }
    const high = hitHeight(map, p),
      eye = eyeHeight(map, p)
    const ray = () => bodyEntry(map, p, p.x - 3, high - 0.05, p.z, 1, 0, 0)
    assert(Number.isFinite(ray()))
    for (let j = 0; j < 12; j++) move(map, p, 1 / 30)
    assert.equal(p.crouch, 1)
    assert.equal(ray(), Infinity)
    assert(eyeHeight(map, p) < eye && eyeHeight(map, p) > 0)
    if (!p.t) assert(hitHeight(map, p) < 1.23 && eyeHeight(map, p) < 1)
    const creep = p.walk
    p.input = { f: 1 }
    for (let j = 0; j < 12; j++) move(map, p, 1 / 30)
    assert.equal(p.crouch, 0)
    assert(p.walk > creep * 1.6)
    assert(Number.isFinite(ray()))
  }
})
