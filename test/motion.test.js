import assert from 'node:assert/strict'
import test from 'node:test'
import clips from '../public/art/movement.js'
import { fitPad } from '../public/footing.js'
import { perch } from '../public/world.js'
import { combatPose, syncCycle, sampleAction, strideRate } from '../public/motion.js'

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

test('Attacks strike on the authored limb, mirror the counterweight and release completely', () => {
  const d = { side: false }
  for (const k of [0, 1, 2, 3, 4]) {
    const joints = ['clawl1', 'jaw', 'tail2', 'hookl', 'head']
    const action = combatPose(d, k, 0.28)
    assert(action[joints[k]].some((v) => Math.abs(v) > 0.025))
    assert(action.body[2] < 0)
    assert(!combatPose(d, k, 1))
  }
  const a = combatPose(d, 0, 0.21)
  d.side = true
  const b = combatPose(d, 0, 0.21)
  assert.equal(a.clawl1[0], b.clawr1[0])
  assert.equal(a.clawl1[1], -b.clawr1[1])
  assert.equal(a.body[0], -b.body[0])
  assert(!a.clawr1 && !b.clawl1)
  assert.equal(combatPose(d, 0, -0.001), undefined)
  const core = combatPose({ coreOnly: true, side: true }, 0, 0.21)
  assert(!core.clawr1)
  for (const name of ['body', 'head', 'tail1', 'jaw']) assert.deepEqual(core[name], b[name])
})

test('Network stride correction takes the short arc through the loop seam', () => {
  const tau = 2 * Math.PI
  assert.equal(syncCycle(undefined, 5), 5)
  assert(syncCycle(tau - 0.05, 0.05) > tau - 0.05)
  assert(syncCycle(0.05, tau - 0.05) < 0.05)
  assert(syncCycle(1, 4) <= 1.141)
})

test('Boots lock in world space, release on lift and follow the ramp under each foot', () => {
  const map = { bridges: [{ x: 0, z: 0, h: 1, d: 3, w: 12, run: 4 }] }
  const root = { x: -4, z: 0 },
    foot = {}
  function sample(planted, forward = -0.5) {
    const step = { x: 0, y: 0.07, z: forward }
    const slope = fitPad(map, root, -Math.PI / 2, step, foot, planted)
    return { step, slope }
  }
  const { step, slope } = sample(true)
  assert(Math.abs(slope - 0.25) < 1e-6)
  assert(Math.abs(step.y - 0.195) < 1e-6)
  root.x += 0.06
  assert(Math.abs(sample(true).step.z + 0.44) < 1e-6)
  assert.equal(sample(false).step.z, -0.5)
  root.x = 4
  assert(sample(true).slope < 0)
  root.x = 0
  root.z = 1.7
  assert.equal(sample(true).step.y, 0.07)
  assert.equal(sample(true, 1).step.z, 1)
})

test('Skitter wall poses use the contact point on slanted faces and end caps', () => {
  const c = Math.SQRT1_2
  const map = { vents: [], walls: [{ x: 0, z: 0, w: 4, d: 1, kind: 'wall', ux: c, uz: c }] }
  for (const [x, z, nx, nz] of [
    [-0.97 * c, 0.97 * c, -c, c],
    [2.4 * c, 2.4 * c, c, c],
  ]) {
    const p = { t: 1, k: 0, x, z }
    const azimuth = ((2 - perch(map, p)) * Math.PI) / 2
    assert(Math.abs(Math.sin(azimuth) - nx) < 1e-6)
    assert(Math.abs(Math.cos(azimuth) - nz) < 1e-6)
    assert(Math.abs(p.grip - (nx < 0 ? 0.47 : 0.4)) < 1e-6)
  }
})
