import { teamSize } from '../public/world.js'

// A private room can hold the simulation at tick zero. The lobby clock
// runs separately so even a long wait earns no income or spawn advantage.
export class ReadyCheck {
  ready = new Set()
  ticks = 0
  change(p, ready) {
    if (ready === true) this.ready.add(p.id)
    else {
      this.ready.delete(p.id)
      this.ticks = 0
    }
  }
  step(game) {
    const humans = game.players.filter((p) => !p.bot)
    const complete =
      game.players.length === teamSize * 2 &&
      humans.length > 0 &&
      humans.every((p) => !p.detached && this.ready.has(p.id))
    if (!complete) this.ticks = 0
    else if (++this.ticks > 90) return null
    return {
      ready: [...this.ready],
      reconnecting: humans.filter((p) => p.detached).map((p) => p.id),
      countdown: this.ticks ? 4 - Math.ceil(this.ticks / 30) : 0,
    }
  }
}
