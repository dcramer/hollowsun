import { inDuct, sill, role } from '../public/world.js'
import { Game } from '../server/game.js'
const [count = 1, firstSeed = 1000] = process.argv.slice(2).map(Number)
for (let i = 0; i < count; i++) {
  const size = 5,
    seed = firstSeed + i
  // Repeat a round from a reported seed without affecting production randomness.
  let state = seed
  Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const game = new Game(size, true, () => seed % 4)
  const data = {
    size,
    seed,
    opening: game.opening,
    bases: game.cores.map((b) => b.name),
    unlocks: [{}, {}],
    deployments: {},
    passagesAt: [],
    visits: 0,
    firstIncome: null,
    firstResearch: null,
    breach: null,
  }
  while (!game.end) {
    game.tick(1 / 30)
    const t = Math.round(game.time)
    for (const p of game.players) {
      if (p.k > 0) data.deployments[role(p).name] ??= t
      const inside = p.ground && Math.abs(p.y - sill) < 0.001 && inDuct(game.map, p)
      if (inside && !p.wasInside) data.visits++
      p.wasInside = inside
    }
    for (const team of game.teams)
      for (const k of ['power', 'armor', 'wings', 'mantle', 'tracking', 'breach'])
        if (team[k]) data.unlocks[team.t][k] ??= t
    if (game.map.phase) data.passagesAt[game.map.phase - 1] ??= t
    if (game.teams.some((a) => a.rigs)) data.firstIncome ??= t
    if (game.teams.some((a) => a.power || a.armor)) data.firstResearch ??= t
    if (game.teams.some((a) => a.breach)) data.breach ??= t
    game.events = []
  }
  console.log(
    JSON.stringify({
      ...data,
      seconds: Math.round(game.time),
      winner: game.end.winner,
      passages: game.map.phase,
      deliveries: game.teams.map((t) => t.deliveries),
      remaining: game.cores.map((b) => Math.round(b.hp)),
      production: game.teams.map((a) => Math.round(a.score)),
      kills: game.teams.map((a, i) =>
        game.players.filter((p) => p.t === i).reduce((sum, p) => sum + p.kills, 0),
      ),
    }),
  )
}
