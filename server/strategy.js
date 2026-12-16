import { concealed } from '../public/scouting.js'
import { alive, dist, researchError } from '../public/world.js'

// The opening belongs to the whole squad. Keep the plan off the wire, and
// commit to the same route long enough to reach a room and fight for it.
const openings = [
  [
    ['Escort', [0, 1, 2], ['armor', 'power', 'wings', 'industry']],
    ['Crossfire', [1, 0, 2], ['power', 'armor', 'wings', 'industry']],
    ['Entrench', [0, 2, 1], ['armor', 'industry', 'power', 'renew', 'wings']],
  ],
  [
    ['Hunt', [2, 1, 0], ['power', 'wings', 'armor', 'industry']],
    ['Stampede', [1, 2, 0], ['armor', 'power', 'industry', 'mantle', 'wings']],
    ['Overgrow', [2, 0, 1], ['power', 'industry', 'armor', 'wings']],
  ],
]
export function opening(t, roll = Math.random()) {
  const [name, lanes, tech] = openings[t][Math.floor(roll * openings[t].length)]
  return { name, lanes, tech, focus: lanes[0], committed: 24, rotations: 0, threats: [0, 0, 0] }
}
export function nextProject(game, t) {
  const team = game.teams[t]
  const plan = game.plans[t]
  // Heavy defenses seen on two fronts justify unlocking the heavy early.
  // Don't reserve a 233-lumen project while cut off from the network.
  const response = plan.counter?.until > game.time ? plan.counter.projects : []
  const priorities =
    plan.threats.filter((n) => n >= 2).length >= 2
      ? ['armor', 'mantle', ...response, ...plan.tech]
      : [...response, ...plan.tech]
  return priorities.find(
    (key) => (team.rigs || !['industry', 'mantle'].includes(key)) && !researchError(team, key),
  )
}

export function assess(game, t) {
  const plan = game.plans[t]
  const survey = game.surveys[t]
  const units = [...game.players, ...game.buildings]
  const eyes = units.filter((b) => b.t === t && alive(b) && !b.build && !b.offline && b.kind !== 'cover')
  const contacts = units.filter((q) => {
    if (q.t === t || !alive(q)) return false
    if (q.kind) return q.kind === 'sentry' && !q.offline && !q.build && survey.sees(eyes, q)
    return q.marked || q.carrying || (!concealed(game.map, q) && survey.sees(eyes, q))
  })
  // React to equipment the team has actually encountered. A long-range
  // specialist calls for mobile flankers or optics. A heavy needs staying
  // power. Forget the report when patrols stop seeing that loadout.
  const heavy = contacts.some((q) => !q.kind && !q.morph && q.k === 4)
  const specialist = contacts.some((q) => !q.kind && !q.morph && q.k === 3)
  if (heavy || specialist) {
    plan.counter = {
      projects: heavy ? ['armor', 'mantle'] : ['power', 'wings'],
      until: game.time + 90,
    }
  }
  const wells = game.points.slice(0, 3)
  plan.threats = wells.map((n) =>
    contacts.reduce((count, q) => count + (dist(n, q) < 12 ? (q.kind ? 2 : 1) : 0), 0),
  )
  if (game.time >= plan.committed) {
    // Protect working supply under attack. Otherwise rotate the pair off a
    // fortified approach if a less defended path to income is available.
    const held = (n) => n.owner === t && n.rig === 'online'
    const score = (i) => {
      if (held(wells[i])) return wells[i].contested || plan.threats[i] ? 12 : -10
      const support = eyes.filter((q) => !q.kind && dist(wells[i], q) < 13).length
      const pressure = Math.max(0, plan.threats[i] - Math.max(0, support - 1))
      return (plan.focus === i ? 2 : 0) - plan.lanes.indexOf(i) - pressure * 2.5
    }
    const next = plan.lanes.reduce((a, b) => (score(a) >= score(b) ? a : b))
    if (next !== plan.focus) {
      plan.focus = next
      plan.committed = game.time + 24
      plan.rotations++
    }
  }
  return { eyes, contacts }
}
