import { readFileSync } from 'node:fs'
import { time } from '../public/icons.js'
import { teams, teamSize } from '../public/world.js'

function validRound(r) {
  return (
    Number.isInteger(r?.round) &&
    [-1, 0, 1].includes(r.winner) &&
    Number.isFinite(r.seconds) &&
    Array.isArray(r.sides) &&
    r.sides.length === 2 &&
    r.sides.every(
      (s) =>
        typeof s?.bay === 'string' &&
        Number.isInteger(s.minHumans) &&
        Number.isFinite(s.rigSeconds) &&
        Number.isFinite(s.kills),
    )
  )
}

function median(values) {
  const a = values.toSorted((a, b) => a - b)
  return time(Math.round((a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2))
}

function summarize(rounds) {
  const count = (fn) => rounds.filter(fn).length
  const first = (key, t) => {
    const times = rounds.map((r) => r.sides[t][key]).filter(Number.isFinite)
    return times.length ? median(times) + ' (' + times.length + ')' : '—'
  }
  const lead = (key) => count(({ sides }) => sides[0][key] > sides[1][key])
  return {
    Games: rounds.length,
    'V wins': count((r) => r.winner === 0),
    'B wins': count((r) => r.winner === 1),
    Draws: count((r) => r.winner === -1),
    Length: median(rounds.map((r) => r.seconds)),
    'V scout': first('discovered', 0),
    'B scout': first('discovered', 1),
    'V hit': first('firstRaid', 0),
    'B hit': first('firstRaid', 1),
    'V led rigs': lead('rigSeconds'),
    'V led kills': lead('kills'),
  }
}

export function compare(records) {
  const groups = new Map()
  const seen = new Set()
  let duplicates = 0
  let skipped = 0
  function add(label, round) {
    const key = label + ' / ' + round.sides.map((s) => s.bay).join(' vs ')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(round)
  }
  for (const r of records) {
    // All ten clients receive identical reports. Their firstSide fields can differ.
    const id = JSON.stringify(r?.reports ?? r)
    if (seen.has(id)) {
      duplicates++
      continue
    }
    seen.add(id)
    if (
      Array.isArray(r?.stats) &&
      r.stats.length === 2 &&
      r.bases &&
      r.production &&
      r.kills &&
      r.size === teamSize
    ) {
      // One seeded simulation from test/balance.js. Keep these separate from live rooms.
      add('Simulation', {
        winner: r.winner,
        seconds: r.seconds,
        sides: r.stats.map((s, t) => ({
          ...s,
          bay: r.bases[t],
          rigSeconds: r.production[t],
          kills: r.kills[t],
        })),
      })
      continue
    }
    if (
      r?.station !== 'Kestrel' ||
      !r.paired ||
      !Array.isArray(r.reports) ||
      r.reports.length !== 2 ||
      !r.reports.every(validRound) ||
      !Array.isArray(r.factions) ||
      r.factions.join() !== teams.join()
    ) {
      skipped++
      continue
    }
    const [a, b] = r.reports
    if (a.round % 2 !== 1 || b.round !== a.round + 1 || a.sides.some((s, t) => s.bay !== b.sides[t].bay)) {
      skipped++
      continue
    }
    // A disconnect in either round affects the pair. Separating the return leg
    // also keeps players' knowledge of the starting bays out of first-contact times.
    const full = r.reports.every((round) => round.sides.every((s) => s.minHumans === teamSize))
    const label = full ? '10 humans' : 'Partial roster'
    add(label + ' R1', a)
    add(label + ' R2', b)
  }
  const rows = Object.fromEntries(
    [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, summarize(v)]),
  )
  return { rows, duplicates, skipped }
}

if (import.meta.main) {
  const files = process.argv.slice(2)
  if (!files.length) {
    console.error('Usage: node scripts/compare.js <match.json or balance.jsonl> […]')
    process.exitCode = 1
  } else {
    const records = files.flatMap((path) => {
      const text = readFileSync(path, 'utf8')
      return path.endsWith('.jsonl')
        ? text
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => JSON.parse(line))
        : [JSON.parse(text)]
    })
    const { rows, duplicates, skipped } = compare(records)
    console.table(rows)
    console.log(
      'V = Vanguard, B = Brood. Times show medians. Parentheses count games reaching the milestone.',
    )
    console.log(
      'Duplicate results ignored:',
      duplicates,
      '  Incomplete or unsupported results skipped:',
      skipped,
    )
  }
}
