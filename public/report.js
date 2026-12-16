import { esc, time } from './icons.js'
import { teams } from './world.js'

// Slots move with their squad. In round two the faction indices reverse.
export function score(reports, firstSide) {
  const wins = [0, 0]
  reports.forEach(({ winner }, i) => {
    if (winner >= 0) wins[winner ^ firstSide ^ i]++
  })
  return wins
}

function outcome(report, t) {
  return report.winner < 0 ? 'Draw' : report.winner === t ? 'Victory' : 'Defeat'
}

export function resultPanel(end, p, paired) {
  const reports = end.reports
  const last = reports.at(-1)
  const side = p.t
  const wins = score(reports, side ^ (reports.length - 1))
  const lead = paired ? 'Round ' + reports.length + ' / 2 &nbsp; · &nbsp; ' : ''
  const next = !paired ? 'Next round' : reports.length === 1 ? 'Switching sides' : 'New pairing'
  return `<header class="orbit">
    <small>${lead}${last.timeout ? 'Time expired' : 'Base destroyed'} &nbsp; · &nbsp; ${time(last.seconds)}</small>
    <h2>${outcome(last, side)}</h2>
    <strong>${teams[side]} &nbsp; / &nbsp; ${esc(last.sides[side].bay)}</strong>
    ${paired ? `<div class="seriesScore"><small>Your squad</small><b>${wins[0]} – ${wins[1]}</b><small>Round wins</small></div>` : ''}
  </header>
  <div class="personal">${[
    ['Eliminations', p.kills],
    ['Deaths', p.deaths],
    ['Captures', p.caps],
    ['Fragments', p.deliveries],
  ]
    .map(([label, n]) => `<div><b>${n}</b><small>${label}</small></div>`)
    .join('')}</div>
  <div class="row"><small>${next} in <span id="resetClock"></span></small><button>${reports.length === 2 ? 'Compare rounds' : 'Round report'} &nbsp; ↗</button></div>`
}
const metrics = [
  ['First rig', 'firstRig'],
  ['First paid loadout', 'firstPaid'],
  ['Enemy base found', 'discovered'],
  ['First base hit', 'firstRaid'],
  ['Breach research', 'breach'],
  ['Rig time', 'rigSeconds'],
  ['Eliminations', 'kills'],
  ['Fragments', 'deliveries'],
  ['Base HP', 'remaining'],
]

export function reportTable(reports, firstSide, paired = reports.length === 2) {
  const pair = reports.length === 2
  const [mine, theirs] = score(reports, firstSide)
  const title = pair ? `Your squad &nbsp; ${mine} – ${theirs} &nbsp; Rivals` : outcome(reports[0], firstSide)
  const bays = reports[0].sides.map((s) => esc(s.bay)).join(' &nbsp; / &nbsp; ')
  const fields = reports.flatMap((r, i) =>
    r.sides.map((side, t) => ({ side, t, win: r.winner === t, ours: (firstSide ^ i) === t })),
  )
  const humans = fields.every(({ side }) => side.minHumans === 5)
  const rows = metrics.map(([label, key]) => {
    const cells = fields.map(({ side }) => {
      const n = side[key]
      const text = n == null ? '—' : ['kills', 'deliveries', 'remaining'].includes(key) ? n : time(n)
      return `<td>${text}</td>`
    })
    return `<tr><th scope="row">${label}</th>${cells.join('')}</tr>`
  })
  return `<div class="orbit">
    <small>${bays}</small><h3>${title}</h3>
    <small>${humans ? '10 humans throughout' : 'Fewer than 10 humans for part or all of play'}</small>
  </div>
  <div class="compare"><table>
    <thead><tr><th>Station time</th>${reports.map((r, i) => `<th colspan="2" scope="colgroup">Round ${paired ? i + 1 : r.round} &nbsp; · &nbsp; ${time(r.seconds)}</th>`).join('')}</tr>
    <tr><th>Faction</th>${fields.map(({ t, win, ours }) => `<th scope="col" class="faction${t}">${teams[t]}<span>${ours ? 'You' : 'Rival'}${win ? ' · Win' : ''}</span></th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table></div>
  <p>Rig time adds up the time each extractor produced income. A dash means the event never happened.</p>`
}

export function saveReport(reports, firstSide, paired) {
  const data = { station: 'Kestrel', factions: teams, paired, firstSide, reports }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  link.download = 'hollow-sun-round-' + reports[0].round + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
