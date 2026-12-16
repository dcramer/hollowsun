import assert from 'node:assert/strict'
import test from 'node:test'
import { reportTable, score } from '../public/report.js'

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
