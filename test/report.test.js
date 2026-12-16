import assert from 'node:assert/strict'
import test from 'node:test'
import { reportTable, score } from '../public/report.js'
import { compare } from '../scripts/compare.js'
import { teams } from '../public/world.js'

test('Count wins by squad after the side switch, including draws', () => {
  const sweep = [{ winner: 0 }, { winner: 1 }]
  assert.deepEqual(score(sweep, 0), [2, 0])
  assert.deepEqual(score(sweep, 1), [0, 2])
  assert.deepEqual(score([{ winner: 0 }, { winner: 0 }], 1), [1, 1])
  assert.deepEqual(score([{ winner: -1 }, { winner: 0 }], 1), [1, 0])
  assert.deepEqual(score([{ winner: -1 }], 0), [0, 0])
})

test('Time zero, missing milestones and partial rosters have distinct report labels', () => {
  const side = { bay: 'Dock A', minHumans: 5, firstRig: 0, discovered: null, rigSeconds: 4230 }
  const first = { round: 7, winner: 0, seconds: 140, sides: [side, { ...side, bay: 'Med Lab' }] }
  const body = reportTable([first], 0)
  assert.match(body, /Round 7/)
  assert.match(reportTable([first], 0, true), /Round 1/)
  assert.match(body, /10 humans throughout/)
  assert.match(body, /00:00/)
  assert.match(body, /70:30/)
  assert.match(body, /—/)
  const pair = reportTable([first, { ...first, sides: [{ ...side, minHumans: 4 }, side] }], 0)
  assert.match(pair, /Fewer than 10 humans/)
  assert.equal(pair.match(/You · Win/g).length, 1)
  assert.equal(pair.match(/Rival · Win/g).length, 1)
})

test('Compare one copy of each pair and isolate repeat scouting and short rosters', () => {
  const side = { bay: 'Uplink', minHumans: 5, rigSeconds: 125, kills: 10, discovered: 0, firstRaid: null }
  const sides = [side, { ...side, bay: 'Dock B', rigSeconds: 97 }]
  const a = { round: 1, winner: 1, seconds: 500, sides }
  const b = { round: 2, winner: -1, seconds: 1440, sides }
  const pair = { station: 'Kestrel', factions: teams, paired: true, reports: [a, b], firstSide: 0 }
  const short = { ...b, sides: [side, { ...sides[1], minHumans: 4 }] }
  const missing = { ...a, sides: [{ ...side, discovered: null, firstRaid: 318 }, sides[1]] }
  const { rows, duplicates, skipped } = compare([
    pair,
    { ...pair, firstSide: 1 },
    { ...pair, reports: [a] },
    { ...pair, reports: [a, short] },
    { ...pair, reports: [missing, b] },
    { ...pair, reports: [a, { ...b, sides: [...sides].reverse() }] },
  ])
  assert.equal(duplicates, 1)
  assert.equal(skipped, 2)
  const start = rows['10 humans R1 / Uplink vs Dock B']
  assert.equal(start.Games, 2)
  assert.equal(start['B wins'], 2)
  assert.equal(start['V led rigs'], 2)
  assert.equal(start['V scout'], '00:00 (1)')
  assert.equal(start['V hit'], '05:18 (1)')
  assert.equal(rows['10 humans R2 / Uplink vs Dock B'].Draws, 2)
  assert.equal(rows['Partial roster R1 / Uplink vs Dock B'].Games, 1)
  assert.equal(rows['Partial roster R2 / Uplink vs Dock B'].Games, 1)
})

test('Keep bot simulations separate by starting bays and retain unreached milestones', () => {
  const run = {
    size: 5,
    winner: 0,
    seconds: 1300,
    bases: ['Dock A', 'Med Lab'],
    production: [1500, 1600],
    kills: [100, 90],
    stats: [
      { discovered: null, firstRaid: null },
      { discovered: 53, firstRaid: 110 },
    ],
  }
  const { rows } = compare([run, { ...run, seconds: 1304, stats: [{ discovered: 130 }, { discovered: 57 }] }])
  const summary = rows['Simulation / Dock A vs Med Lab']
  assert.equal(summary.Length, '21:42')
  assert.equal(summary['V scout'], '02:10 (1)')
  assert.equal(summary['V hit'], '—')
  assert.equal(summary['B scout'], '00:55 (2)')
  assert.equal(summary['V led kills'], 2)
  assert.equal(summary['V led rigs'], 0)
})
