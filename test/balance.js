import { brood, inDuct, sill, role } from '../public/world.js'
import { Game } from '../server/game.js'
import { opening } from '../server/strategy.js'
const [count = 1, firstSeed = 1000] = process.argv.slice(2, 4).map(Number)
const detailed = process.argv.includes('--detail')
for (let i = 0; i < count; i++) {
  const size = 5,
    seed = firstSeed + i
  // Repeat a round from a reported seed without affecting production randomness.
  let state = seed
  Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const game = new Game(size, true, () => seed % 4)
  // Across 36 consecutive seeds each of the nine strategy matchups plays
  // all four station layouts, independent of the PRNG's first draw.
  if (process.argv[4] === 'matrix') {
    game.plans = [4, 12].map((stride, t) => opening(game, t, (Math.floor(seed / stride) % 3) / 3))
  }
  const stats = game.teams.map(() => ({
    bySource: {},
    coreHits: 0,
    unattended: 0,
    firstRaid: null,
    discovered: null,
    rigSeconds: {},
    purchases: 0,
    research: [],
    shots: 0,
    contacts: 0,
    critical: 0,
    attacks: detailed ? {} : undefined,
  }))
  const damage = game.damage.bind(game)
  game.damage = (q, n, p, gear) => {
    const before = q.hp
    damage(q, n, p, gear)
    if (q.kind !== 'core' || q.hp === before) return
    const a = stats[1 - q.t]
    const key = p?.kind || (p ? role(p).name : q.acid > 0 ? 'acid' : 'area')
    a.bySource[key] = (a.bySource[key] || 0) + before - q.hp
    a.firstRaid ??= Math.round(game.time)
    a.coreHits++
    if (!game.players.some((b) => b.t === q.t && b.hp && Math.hypot(q.x - b.x, q.z - b.z) < 14))
      a.unattended++
  }
  const action = game.action.bind(game)
  game.action = (t, k, pos) => {
    const error = action(t, k, pos)
    if (!error) {
      stats[t].purchases++
      if (game.teams[t].project?.kind === k) stats[t].research.push(k)
    }
    return error
  }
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
    for (const survey of game.surveys) if (survey.stronghold) stats[survey.t].discovered ??= t
    for (const n of game.points)
      if (n.rig === 'online') {
        const a = stats[n.owner].rigSeconds
        a[n.id] = (a[n.id] || 0) + 1 / 30
      }
    for (const [type, owner, third, fourth, , , hit, critical] of game.events) {
      const melee = type === 'slash'
      if (type !== 'shot' && type !== 'splat' && !(detailed && melee)) continue
      const shooter = game.players.find((p) => p.id === owner)
      if (!shooter) continue
      const a = stats[shooter.t]
      const target = melee ? third : hit
      const body = game.players.some((p) => p.id === target)
      if (!melee) {
        a.shots++
        if (body) a.contacts++
        if (critical) a.critical++
      }
      if (detailed) {
        const source = shooter.t ? brood[melee ? fourth : third] : role(shooter)
        const counts = (a.attacks[source.name] ??= {
          misses: 0,
          structures: 0,
          players: 0,
          critical: 0,
          ambush: 0,
        })
        if (!target) counts.misses++
        else if (!body) counts.structures++
        else {
          counts.players++
          if (melee && hit) counts.ambush++
          if (critical) counts.critical++
        }
      }
    }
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
  for (const s of stats)
    for (const group of [s.bySource, s.rigSeconds])
      for (const key in group) group[key] = Math.round(group[key])
  console.log(
    JSON.stringify({
      ...data,
      plans: game.plans.map(({ name, rotations }) => ({ name, rotations })),
      stats,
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
