import assert from 'node:assert/strict'
import test from 'node:test'
import clips from '../public/art/movement.js'
import { sampleAction, strideRate } from '../public/motion.js'

test('The six animated bodies have seamless Blender loops with finite joint samples', () => {
  assert.equal(Object.keys(clips).length, 6)
  for (const rig of Object.values(clips)) {
    for (const clip of Object.values(rig)) {
      for (const [joint, keys] of Object.entries(clip.tracks)) {
        assert.equal(keys.length, 25, joint)
        assert(
          keys.every((key) => key.every(Number.isFinite)),
          joint,
        )
        for (let i = 0; i < keys[0].length; i++) assert(Math.abs(keys[0][i] - keys.at(-1)[i]) < 0.0001, joint)
      }
    }
  }
})

test('Preview IDs and all three frame rates give the same phase and pad position', () => {
  for (let k = 0; k < 6; k++) {
    const runs = [30, 60, 144].map((hz) => {
      const d = { air: 0, duck: 0 }
      for (let i = 0; i < hz; i++) sampleAction(d, k, { id: -2 }, 4.33, 1 / hz)
      return d
    })
    for (const d of runs) {
      assert(Math.abs(runs[0].phase - d.phase) < 0.0001)
      assert(d.keys.body.every(Number.isFinite))
      if (k !== 3) assert(Math.abs(runs[0].keys.frontl2[2] - d.keys.frontl2[2]) < 0.0001)
    }
  }
})

test('Vanguard planted boot travels backwards at ground speed and clears it on recovery', () => {
  for (const [kind, duck] of [
    ['stride', 0],
    ['stalk', 1],
  ]) {
    const { tracks, gait } = clips[5][kind],
      feet = tracks.frontl2
    const rate = strideRate(5, gait[1], duck)
    for (let i = 1; i <= 5; i++) {
      const shift = (feet[i][2] - feet[i - 1][2]) * 24 * rate
      assert(Math.abs(shift - gait[1]) < 0.02)
      assert(Math.abs(feet[i][1]) < 0.002)
    }
    assert(Math.max(...feet.map((f) => f[1])) > (duck ? 0.065 : 0.23))
  }
})

test('The pounce blends out after a release and the Luna has a delayed wingtip', () => {
  const d = { duck: 0, air: 1, phase: 0 }
  for (let i = 0; i < 10; i++) sampleAction(d, 0, { dash: 0.2 }, 6, 1 / 60)
  assert(d.special > 0.9)
  for (let i = 0; i < 18; i++) sampleAction(d, 0, { dash: 0 }, 6, 1 / 60)
  assert.equal(d.special, 0)
  const { wingl, tipl } = clips[3].stride.tracks
  const peak = (t) => t.findIndex((k) => k[2] === Math.max(...t.map((x) => x[2])))
  assert.notEqual(peak(wingl), peak(tipl))
})
