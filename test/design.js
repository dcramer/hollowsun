// Replace only the balance tables, preserving authored rules and tactics.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { format } from 'prettier'
import {
  roster,
  utilities,
  upgrades,
  body,
  growth,
  plan,
  tech,
  mutations,
  teams,
  branches,
  projectCost,
  personalIncome,
  teamIncome,
  teamSize,
} from '../public/world.js'
import { buildTime, works } from '../public/fieldworks.js'

const path = new URL('../DESIGN.md', import.meta.url)
export const existing = () => readFileSync(path, 'utf8')
const minutes = (n) => Math.floor(n / 60) + 'm ' + String(n % 60).padStart(2, '0') + 's'
const table = (headers, rows) =>
  [headers, headers.map(() => '---'), ...rows].map((c) => '| ' + c.join(' | ') + ' |').join('\n')
const price = (n) => n || 'Free'
const need = (t, item) => (item.needs ? plan(t)[item.needs].name : 'Open')
const both = [0, 1]
const inventories = (t) => [...roster(t), ...(!t ? utilities : []), ...Object.values(upgrades[t])]
const unlocks = (t, key) =>
  inventories(t)
    .filter((item) => item.needs === key)
    .map((item) => (item.name || item.skill) + ' (' + (item.price ?? item.cost) + ')')
    .join(', ')
const labels = { tracking: '1 active well', breach: 'Attack or armor + 2 active wells' }
const keys = [...branches.flat(), 'tracking', 'breach']
function tables() {
  const primary = roster(0),
    creatures = roster(1)
  return {
    income: table(
      [
        'Online rigs',
        'Team per minute',
        'Per living player per minute',
        'Earn 12 from zero',
        'Earn 48 from zero',
      ],
      Array.from({ length: 6 }, (_, r) => [
        r,
        (60 * teamIncome(r)).toFixed(1),
        (60 * personalIncome(r)).toFixed(1),
        ...[12, 48].map((cost) => (r ? minutes(Math.ceil(cost / personalIncome(r))) : 'No income')),
      ]),
    ),
    vanguard: table(
      ['Primary', 'Personal', 'Requires', 'Magazine + reserve', 'Hit', 'Interval', 'Reload', 'Use'],
      primary.map((k) => [
        k.name,
        price(k.price),
        need(0, k),
        k.mag + ' + ' + k.reserve,
        k.damage + (k.pellets ? ' × ' + k.pellets : ''),
        Math.round(30 * k.delay) + ' ticks',
        k.reload + 's',
        k.desc,
      ]),
    ),
    utility: table(
      ['Q module', 'Personal', 'Requires', 'Cooldown', 'Effect'],
      utilities.map((m) => [m.skill, price(m.price), need(0, m), m.cd + 's', m.desc]),
    ),
    brood: table(
      [
        'Form',
        'Personal',
        'Requires',
        'Growth',
        'Height',
        'HP',
        'Attack',
        'Hit',
        'Interval',
        'Reach',
        'Q and cooldown',
      ],
      creatures.map((k, i) => [
        k.name,
        price(k.price),
        need(1, k),
        growth[i] + 's',
        body[i].height.toFixed(2) + ' m',
        k.hp,
        k.gear,
        k.damage,
        Math.round(k.delay * 30) + ' ticks',
        k.reach + ' m',
        k.skill + ' · ' + k.cd + 's',
      ]),
    ),
    gear: table(
      ['Side', 'Specialization', 'Personal', 'Requires', 'Effect'],
      both.flatMap((t) =>
        Object.values(upgrades[t]).map((m) => [teams[t], m.name, m.cost, need(t, m), m.desc]),
      ),
    ),
    projects: both
      .map(
        (t) =>
          '### ' +
          teams[t] +
          ' research\n\n' +
          table(
            ['Project', 'Requires', 'Team', 'Lab time', 'Effect', 'Purchases opened (personal)'],
            keys.map((key) => {
              const m = plan(t)[key]
              return [
                m.name,
                labels[key] || need(t, m),
                m.cost,
                m.seconds + 's',
                m.desc,
                unlocks(t, key) || '—',
              ]
            }),
          ),
      )
      .join('\n\n'),
    sites: table(
      [
        'Vanguard / Brood',
        'Team',
        'With industry',
        'Health',
        'Build time',
        'Vanguard service',
        'Brood service',
      ],
      Object.keys(mutations)
        .filter((k) => mutations[k].hp)
        .map((k) => [
          (tech[k]?.name || '—') + ' / ' + mutations[k].name,
          mutations[k].cost,
          projectCost({ t: 1, industry: true }, k),
          mutations[k].hp + (k === 'tap' ? teamSize * 71 : 0),
          buildTime[k] + 's',
          tech[k]?.desc || '—',
          mutations[k].desc,
        ]),
    ),
    cover: table(
      ['Field work', 'Personal', 'Health', 'Height', 'Build time'],
      works.map((m) => [m.name, m.cost, m.hp, m.h + ' m', buildTime.cover + 's']),
    ),
    support: table(
      ['Vanguard / Brood', 'Team', 'Cooldown', 'Vanguard effect', 'Brood effect'],
      ['surge', 'storm'].map((k) => [
        tech[k].name + ' / ' + mutations[k].name,
        tech[k].cost,
        tech[k].cooldown + 's',
        tech[k].desc,
        mutations[k].desc,
      ]),
    ),
  }
}
export async function refresh(input) {
  let text = input
  for (const [id, rows] of Object.entries(tables())) {
    const start = '<!-- rules ' + id + ' -->',
      end = '<!-- end ' + id + ' -->'
    const first = text.indexOf(start),
      last = text.indexOf(end)
    if (first < 0 || last < first) throw new Error('Missing rules section ' + id)
    const block = await format(rows, { parser: 'markdown', proseWrap: 'never' })
    text = text.slice(0, first) + start + '\n\n' + block + '\n' + text.slice(last)
  }
  return text
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  writeFileSync(path, await refresh(existing()))
