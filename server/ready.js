import { homes, teamSize } from '../public/world.js'

// In paired private rooms everyone keeps their seat, including AI and
// disconnected players. Change sides before spawning the fresh bodies.
export class SideSwap {
  remaining = []
  next(game) {
    for (const p of game.players) p.t = 1 - p.t
    if (game.round % 2) return game.opening
    // The first pair uses the ordinary random start. Finish all four
    // combinations before repeating one, even across a rotation boundary.
    if (!this.remaining.length) {
      this.remaining = Array.from({ length: homes[0].length * homes[1].length }, (_, i) => i)
      if (game.round === 2) this.remaining.splice(game.opening, 1)
    }
    const choices = this.remaining.filter((i) => i !== game.opening)
    const next = choices[Math.floor(Math.random() * choices.length)]
    this.remaining.splice(this.remaining.indexOf(next), 1)
    return next
  }
}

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
