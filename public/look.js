// Pointer lock may report a warp to the centre of the window as a single
// relative sample, especially at focus changes. Keep normal aim synchronous.
// Only defer an anomalous axis, and accept it on a sustained fast sweep.
export class MouseLook {
  reset() {
    this.at = -Infinity
    this.x = this.y = this.pendingX = this.pendingY = 0
  }
  constructor() {
    this.reset()
  }
  move(e) {
    let dx = 0,
      dy = 0
    const batch = e.getCoalescedEvents?.()
    for (const s of batch?.length ? batch : [e]) {
      const elapsed = s.timeStamp - this.at
      if (elapsed > 80 || elapsed < 0) this.reset()
      const limit = Math.min(185, 72 + Math.max(0, elapsed - 1) * 8)
      const x = s.movementX,
        y = s.movementY
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      const confirmX = this.pendingX * x > 0 && Math.abs(x) >= Math.abs(this.pendingX) * 0.32 && elapsed <= 24
      const confirmY = this.pendingY * y > 0 && Math.abs(y) >= Math.abs(this.pendingY) * 0.32 && elapsed <= 24
      if (confirmX) dx += this.pendingX
      if (confirmY) dy += this.pendingY
      this.pendingX = !confirmX && Math.abs(x) > Math.max(limit, 4 * Math.abs(this.x)) ? x : 0
      this.pendingY = !confirmY && Math.abs(y) > Math.max(limit, 4 * Math.abs(this.y)) ? y : 0
      dx += this.x = this.pendingX ? 0 : x
      dy += this.y = this.pendingY ? 0 : y
      this.at = s.timeStamp
    }
    return { dx, dy }
  }
}
