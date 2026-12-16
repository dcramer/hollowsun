import { alive, blocked, dist, inDuct, seams, siegeTime } from '../public/world.js'

// Extraction physically undermines the crypt. A squad can withhold production
// to keep a flank sealed, at the cost of slowing its own research.
export function extract(game, dt) {
  const { teams, players, map, events, time } = game
  game.harvest += dt * (teams[0].rigs + teams[1].rigs)
  if (game.harvest >= seams[map.phase]) {
    const point = game.points[map.phase === 0 ? 0 : 2]
    game.openPaths(map.phase + 1)
    game.relic = { x: point.x, z: point.z, origin: point.id, carrier: 0, team: -1, until: time + 83 }
    events.push(['collapse', point.name])
  }
  if (time >= siegeTime && time - dt < siegeTime) events.push(['siege'])
  const item = game.relic
  if (!item) return
  const bearer = players.find((p) => p.id === item.carrier)
  if (time >= item.until) {
    if (bearer) bearer.carrying = false
    game.relic = null
    events.push(['fade'])
    return
  }
  if (item.carrier) {
    if (!bearer || !alive(bearer)) {
      if (bearer) bearer.carrying = false
      item.carrier = 0
      item.team = -1
      item.pickup = time + 0.7
      events.push(['drop'])
      return
    }
    // A lost fragment must remain retrievable by either side.
    if (!inDuct(map, bearer)) {
      item.x = bearer.x
      item.z = bearer.z
    }
    const t = bearer.t
    if (dist(bearer, game.cores[t]) < 7) {
      const team = teams[t]
      team.funds = Math.min(500, team.funds + 70)
      if (team.project) team.project.left = Math.max(0, team.project.left - 16)
      for (const p of players) if (p.t === t) p.lumen = Math.min(60, p.lumen + 5)
      bearer.deliveries++
      bearer.carrying = false
      team.deliveries++
      game.relic = null
      events.push(['bank', t, bearer.name])
    }
    return
  }
  if (item.pickup > time) return
  let closest,
    range = 2.3
  for (const p of players) {
    if (!alive(p) || p.morph || p.y > 2.5 || inDuct(map, p)) continue
    const distance = dist(p, item)
    if (distance < range && !blocked(map, p, item, 0, 1.2)) {
      closest = p
      range = distance
    }
  }
  if (closest) {
    item.carrier = closest.id
    item.team = closest.t
    closest.carrying = true
    closest.path = null
    events.push(['take', closest.t, closest.name])
  }
}
