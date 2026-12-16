import { move, dist, clamp } from './world.js'

// Replay only input that the simulation has yet to acknowledge. Keep the
// visual error separate so a smoothed camera never becomes a collision body.
export class Prediction {
  frames = []
  jump = 0
  offset = { x: 0, y: 0, z: 0 }

  advance(map, p, input, seq, dt) {
    const f = { seq, dt, yaw: p.yaw, pitch: p.pitch, input: { ...input, jump: !!this.jump } }
    this.jump = 0
    this.frames.push(f)
    // Bound work when a tab wakes up after losing connectivity.
    if (this.frames.length > 90) this.frames.shift()
    p.input = f.input
    move(map, p, dt)
  }
  reconcile(map, p, old) {
    const yaw = old.yaw,
      pitch = old.pitch
    if (p.seq >= this.jump) this.jump = 0
    this.frames = this.frames.filter((f) => f.seq > p.seq)
    let duration = 0
    for (const f of this.frames) {
      duration += f.dt
      if (duration > 0.32) break
      p.input = f.input
      p.yaw = f.yaw
      p.pitch = f.pitch
      move(map, p, f.dt)
    }
    p.yaw = yaw
    p.pitch = pitch
    const smooth = dist(old, p) < 1.25 && Math.abs(old.y - p.y) < 1
    for (const axis of ['x', 'y', 'z']) {
      const bound = axis === 'y' ? 0.158 : 0.176
      this.offset[axis] = smooth ? clamp(this.offset[axis] + old[axis] - p[axis], -bound, bound) : 0
    }
  }
  decay(dt) {
    const a = Math.exp(-dt * 16)
    for (const axis of ['x', 'y', 'z']) this.offset[axis] *= a
    return this.offset
  }
}
