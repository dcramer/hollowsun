import { approaches } from './approaches.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { arena, inBounds, inBox, blocked, dist, openingBases, setBases } from '../public/world.js'
import { Game } from '../server/game.js'
import { swing } from '../public/pendulums.js'
import { cell, rows, cols, darkness } from '../public/scouting.js'

for (let opening = 0; opening < 4; opening++) {
  test('Every well fits a Behemoth with any extra door sealed, opening ' + opening, () => {
    const m = arena()
    const starts = openingBases(opening)
    setBases(m, starts)
    // Independent flood test at half-grid resolution, including closed gates,
    // obstacles, flues, cover, and the cores. No jumping or flight.
    const step = m.s / 2,
      w = cols * 2,
      h = rows * 2
    const point = (i) => ({ x: ((i % w) + 0.5) * step - m.w, z: (Math.floor(i / w) + 0.5) * step - m.d })
    const index = (p) => Math.floor((p.z + m.d) / step) * w + Math.floor((p.x + m.w) / step)
    const walls = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) {
      const { x, z } = point(i)
      walls[i] = !inBounds(m, { x, z }, 1.1) || m.human.some((b) => inBox(b, x, z, 1.1))
    }
    const goal = m.points.map(index)
    for (const door of m.doors) {
      const visited = walls.slice()
      const start = goal[1],
        queue = [start]
      visited[start] = 1
      for (let i = 0; i < queue.length; i++) {
        for (const j of [queue[i] - w, queue[i] + w, queue[i] - 1, queue[i] + 1]) {
          if (visited[j]) continue
          const { x, z } = point(j)
          if (inBox(door, x, z, 1.1)) continue
          visited[j] = 1
          queue.push(j)
        }
      }
      for (const place of [...m.points, ...starts.map((b) => ({ ...b, x: b.x + b.dx * 5 }))]) {
        const i = index(place)
        assert(
          !walls[i] && !inBox(door, point(i).x, point(i).z, 1.1) && visited[i],
          JSON.stringify({ door, place }),
        )
      }
    }
  })
  test('Behemoth pilots can reach each well from both starting rooms, opening ' + opening, () => {
    const g = new Game(5, false, () => opening),
      m = g.map
    for (const b of g.cores)
      for (const n of m.points) {
        let p = { x: b.x + b.dx * 5, z: b.z }
        for (const corner of g.routes[3](p, n)) {
          assert(!blocked({ walls: m.human }, p, corner, 1.04), JSON.stringify({ p, corner, n }))
          p = corner
        }
        assert.equal(dist(p, n), 0)
      }
  })
}
test('Cells at all four corners of the expanded level remain distinct', () => {
  const m = arena()
  assert.deepEqual(
    [-1, 1].flatMap((z) => [-1, 1].map((x) => cell(m, { x: x * (m.w - 0.2), z: z * (m.d - 0.2) }))),
    [0, cols - 1, cols * (rows - 1), cols * rows - 1],
  )
})
test('Both sides can reach every well without using any door on their first route', () => {
  const { map, routes } = approaches()
  for (const { direct, alternate, used } of routes) {
    assert(used.length)
    for (const [path, walls] of [
      [direct, map.human],
      [alternate, map.human.concat(used)],
    ]) {
      for (let i = 1; i < path.length; i++) {
        assert(!blocked({ walls }, path[i - 1], path[i], 1.1), JSON.stringify([path[0], path.at(-1), i]))
      }
    }
  }
})

test('All ten field spawns clear the hull, with a free route to the home equipment rack', async () => {
  const { armoryNear } = await import('../public/world.js')
  const { footprint, siteError } = await import('../public/fieldworks.js')
  let opening = 0
  const g = new Game(5, false, () => opening)
  for (const t of [0, 1]) for (let i = 0; i < 5; i++) g.add(t, 'Pilot ' + t + i)
  const pairs = new Set()
  for (opening = 0; opening < 4; opening++) {
    if (opening) g.reset()
    pairs.add(g.cores.map((b) => b.name).join('/'))
    for (const p of g.players) {
      assert.ok(inBounds(g.map, p, 0.55))
      assert.ok(!g.map.human.some((b) => inBox(b, p.x, p.z, 0.55)))
      assert.ok(!g.players.some((q) => q !== p && dist(q, p) < 1.14))
      if (!p.t) assert.ok(armoryNear(p, g.buildings, g.map))
      if (!p.slot && !p.t) assert.ok(!siteError(g.map, g, p, footprint(p)))
    }
    for (const key of ['human', 'crawls', 'solids']) assert.equal(g.map[key].filter((b) => b.home).length, 2)
  }
  assert.equal(pairs.size, 4)
})

test('The other base has no client collider until scouted. A new round clears memory.', () => {
  let opening = 0
  const g = new Game(5, false, () => opening)
  const scout = g.add(0, 'Pilot')
  const client = arena()
  const report = () => {
    const frame = g.surveys[0].frame(g, g.snapshot())
    setBases(
      client,
      frame.buildings.filter((b) => b.kind === 'core'),
    )
    return frame.buildings.find((b) => b.kind === 'core' && b.t === 1)
  }
  const home = { x: scout.x, z: scout.z }
  assert.equal(report(), undefined)
  assert.equal(client.bases[1], undefined)
  for (const key of ['human', 'crawls', 'solids']) assert.equal(client[key].filter((b) => b.home).length, 1)
  const enemy = g.cores[1]
  scout.x = enemy.x - 4.64
  scout.z = enemy.z
  const spotted = report()
  assert.equal(spotted.id, enemy.id)
  assert.equal(client.bases[1].z, enemy.z)
  Object.assign(scout, home)
  enemy.hp -= 222
  assert.equal(report().hp, enemy.max)
  opening = 3
  g.reset()
  assert.equal(report(), undefined)
  assert.equal(client.bases[1], undefined)
  assert.equal(client.bases[0].z, g.cores[0].z)
})

test('All twenty deployment lanes face five clear metres and refits start outside concealment', () => {
  for (let opening = 0; opening < 4; opening++) {
    const game = new Game(5, false, () => opening)
    const map = game.map
    swing(map, 0)
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < 5; i++) {
        const p = game.add(t, 'Crew ' + i)
        const end = { x: p.x + 5 * Math.sin(p.yaw), z: p.z - 5 * Math.cos(p.yaw) }
        const bay = game.cores[t].name + ' ' + i
        assert(!blocked({ walls: map.human.concat(map.sites) }, p, end, 0.42), bay)
        if (!t) assert(darkness(map, p) < 0.68, bay)
      }
    }
  }
})
