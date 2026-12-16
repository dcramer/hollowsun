import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../server/game.js'
import { SideSwap } from '../server/ready.js'
import { startingLumen, roundTime } from '../public/world.js'

const dt = 1 / 30
function reset(game) {
  game.end.reset = game.time
  game.tick(dt)
  assert(!game.end)
  assert.equal(game.time, 0)
}

test('Private pairs rotate through every layout and swap all seats before deploying', () => {
  const game = new Game(5, true, () => 2)
  game.sideSwap = new SideSwap()
  const pilot = game.add(0, 'Pilot')
  const other = game.add(1, 'Hunter')
  const seats = game.players.map((p) => [p.id, p.t, p.slot])
  const layouts = []
  for (let i = 0; i < 16; i++) {
    const t = i % 2
    if (t) assert.equal(game.opening, layouts.at(-1))
    else layouts.push(game.opening)
    assert.deepEqual(
      game.players.map((p) => [p.id, p.t, p.slot]),
      seats.map(([id, first, slot]) => [id, first ^ t, slot]),
    )
    assert.equal(pilot.t, t)
    assert.equal(other.t, 1 - t)
    assert.equal(pilot.k, 0)
    assert.equal(pilot.gear, null)
    assert.equal(pilot.lumen, startingLumen)
    assert.equal(pilot.hp, t ? 105 : 125)
    assert.equal(game.teams[t].commander, 0)
    assert(!game.surveys[t].stronghold)
    assert(!game.snapshot().end)
    assert(!game.snapshot().previous)
    game.teams[t].commander = pilot.id
    pilot.lumen = 46
    game.damage(game.cores[1 - t], 1e6)
    game.tick(dt)
    assert.equal(game.end.reports.length, t + 1)
    if (t) {
      const [a, b] = game.end.reports
      assert.deepEqual(
        a.sides.map((q) => q.bay),
        b.sides.map((q) => q.bay),
      )
      assert.deepEqual([a.winner, b.winner], [0, 1])
    }
    reset(game)
  }
  for (const group of [layouts.slice(0, 4), layouts.slice(4)]) assert.equal(new Set(group).size, 4)
  assert.notEqual(layouts[3], layouts[4])
})

test('Reports count completed purchases, actual scouting, first damage and leavers only at round end', () => {
  const game = new Game(5, false, () => 0)
  const marine = game.add(0, 'Pilot')
  const rival = game.add(1, 'Hunter')
  const core = game.cores[1]
  game.time = 10
  game.refit(marine, 0, 0, 0)
  game.damage(core, 0)
  game.time = 18
  game.refit(marine, 0, 1, 5)
  game.time = 33
  game.surveys[0].scout(game, [{ ...marine, x: core.x + core.dx * 5, z: core.z }])
  game.time = 41
  game.damage(core, 16, marine)
  rival.safe = 0
  game.damage(rival, 1000, marine)
  game.remove(marine)
  const before = game.surveys[1].frame(game, game.snapshot())
  assert(!before.end && !before.reports && !before.totals)
  game.teams[0].score = 91.8
  game.teams[0].project = { kind: 'breach', left: dt / 2 }
  game.tick(dt)
  game.time = roundTime
  game.tick(dt)
  const [report] = game.end.reports
  const [a, b] = report.sides
  assert(report.timeout)
  assert.equal(a.bay, 'Dock A')
  assert.equal(a.firstPaid, 18)
  assert.equal(a.discovered, 33)
  assert.equal(a.firstRaid, 41)
  assert.equal(a.kills, 1)
  assert.equal(a.minHumans, 0)
  assert.equal(a.breach, 41)
  assert.equal(a.rigSeconds, 92)
  // Revealing the map after the round cannot retroactively award a scout.
  game.surveys[1].frame(game, game.snapshot())
  assert.equal(b.discovered, null)
  assert.equal(b.firstRaid, null)
  reset(game)
  assert.equal(game.previous[0], report)
  assert.equal(rival.t, 1)
  assert.equal(game.opening, 0)
  assert.equal(game.totals[0].kills, 0)
  assert.equal(game.surveys[0].discovered, undefined)
})
