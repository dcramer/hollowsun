import actions from './art/movement.js'

// Common timing for the view model and the skeleton. Strike early in
// the attack period, then let the joints unfold under their own weight.
const peak = [0.218, 0.27, 0.189, 0.24, 0.318]
export function strike(k, t) {
  const contact = peak[k]
  if (t <= 0 || t >= 1) return 0
  const x = t < contact ? t / contact : (1 - t) / (1 - contact)
  return x * x * (3 - 2 * x)
}

const tau = Math.PI * 2
function read(track, t, i) {
  if (!track) return 0
  const f = t * (track.length - 1),
    j = Math.min(Math.floor(f), track.length - 2)
  return track[j][i] + (track[j + 1][i] - track[j][i]) * (f - j)
}

// Preserve the distance covered by a planted paw when playback speed changes.
// Sample the Blender body, pad and secondary tracks on one shared clock.
export function strideRate(k, speed, duck) {
  const { stride, stalk } = actions[k]
  const run = stride.gait[0] / stride.gait[1]
  const low = stalk ? stalk.gait[0] / stalk.gait[1] : run
  return Math.min(1.26 * stride.gait[0], speed * (run + (low - run) * duck))
}
export function sampleAction(d, k, q, speed, dt) {
  const { stride, stalk, surge } = actions[k]
  const duck = d.duck
  const hz = k === 3 ? 0.74 + d.air * 1.16 : strideRate(k, speed, duck)
  // The two preview rigs use negative IDs. Always start inside the loop.
  const start = d.phase ?? Math.abs(q.id ?? 0)
  d.phase = (start + dt * tau * hz * (k === 3 ? 1 : 1 - 0.77 * d.air)) % tau
  const t = d.phase / tau
  const carry = k === 4 ? d.skill > 0 : q.dash > 0
  if (carry && !d.activeSpecial) d.timeSpecial = 0
  d.activeSpecial = carry
  d.timeSpecial = Math.min(1, (d.timeSpecial ?? 1) + dt / (k === 4 ? 0.59 : k === 1 ? 0.275 : 0.35))
  const a = d.timeSpecial
  const mix = surge ? Math.min(1, Math.min(a, 1 - a) * 5) : 0
  d.special = mix
  d.keys ??= {}
  for (const name in stride.tracks) {
    if (d.coreOnly && name !== 'body' && name !== 'head' && !name.startsWith('tail')) continue
    const frames = stride.tracks[name]
    const dest = (d.keys[name] ??= new Float32Array(frames[0].length))
    for (let i = 0; i < dest.length; i++) {
      let v = read(frames, t, i)
      if (stalk && duck > 0.001) v += (read(stalk.tracks[name], t, i) - v) * duck
      if (mix > 0) v += (read(surge.tracks[name], a, i) - v) * mix
      dest[i] = v
    }
  }
}
