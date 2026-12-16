// Use the Behemoth navigation graph for both sides so the comparison
// describes the arena's geometry independently of flight or climbing.
import { navigation } from '../server/ai.js'
import { arena, blocked, openingBases, setBases } from '../public/world.js'

export function approaches(opening = 0) {
  const map = arena()
  const starts = openingBases(opening)
  setBases(map, starts)
  const pad = 1.1
  const board = { ...map, walls: map.human }
  const plan = navigation(board, pad)
  const routes = []
  for (const home of starts)
    for (const well of map.points) {
      const start = { x: home.x + home.dx * 5, z: home.z }
      const direct = [start, ...plan(start, well)]
      const used = map.doors.filter((d) =>
        direct.slice(1).some((p, i) => blocked({ walls: [d] }, direct[i], p, 0)),
      )
      const sealed = { ...map, walls: map.human.concat(used) }
      const alternate = [start, ...navigation(sealed, pad)(start, well)]
      routes.push({ direct, alternate, used })
    }
  return { map, routes }
}

// Run node test/approaches.js to refresh the offline route diagram after a layout change.
if (import.meta.main) {
  const { writeFileSync } = await import('node:fs')
  const surveys = Array.from({ length: 4 }, (_, i) => approaches(i))
  const { map } = surveys[0]
  const { walls, doors, vents, points, w, d } = map
  const data = {
    contours: map.contours,
    bridges: map.bridges,
    walls,
    doors,
    vents,
    points,
    w,
    d,
    openings: surveys.map(({ map, routes }) => ({
      bases: map.bases,
      routes: routes.map(({ direct, alternate }) =>
        [direct, alternate].map((path) => path.map(({ x, z }) => [x, z])),
      ),
    })),
  }
  writeFileSync(
    new URL('../docs/routes.js', import.meta.url),
    'const arenaData = ' +
      JSON.stringify(data, (key, value) =>
        typeof value === 'number' ? Math.round(value * 10000) / 10000 : value,
      ) +
      '\n',
  )
}
