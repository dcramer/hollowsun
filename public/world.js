import { outlineOf, enclose, inside, masonry, groundAt } from './layout.js'
import { sprint, weight } from './handling.js'
import { recesses, cols, rows, charge, cell } from './scouting.js'
// Shared by the simulation and renderer. Distances are in metres, time in seconds.
export const teamSize = 5
export const teams = ['Vanguard', 'Brood']
export const colors = ['#a1d9dd', '#ed805e']
// A Vanguard changes primary and utility independently on one chassis.
export const kits = [
  ['Vesper', 'Carbine', 30, 120, 27, 6 / 30, 1.75, 'Automatic mid-range fire.'],
  ['Cinder', 'Scattergun', 8, 40, 15, 26 / 30, 2.16, 'Eight pellets per shell. Focus tightens the spread.'],
  ['Finch', 'SMG', 44, 176, 19, 4 / 30, 1.48, 'Rapid fire and a short reload for close pursuits.'],
  ['Vigil', 'Rifle', 7, 28, 78, 27 / 30, 2.05, 'Hold focus for a magnified sight.'],
  ['Bastion', 'LMG', 64, 192, 37, 7 / 30, 2.85, 'Sustained fire for suppressing an approach.'],
].map(([name, gear, mag, reserve, damage, delay, reload, desc], i) => ({
  name,
  gear,
  mag,
  reserve,
  damage,
  delay,
  reload,
  desc,
  hp: 125,
  speed: 7.8,
  ...(i === 1 ? { pellets: 8, reach: 22 } : {}),
  price: [0, 18, 14, 24, 36][i],
  ...(i === 3 ? { needs: 'wings' } : i === 4 ? { needs: 'mantle' } : {}),
}))
export const utilities = [
  { skill: 'Jet dash', price: 0, cd: 6, desc: 'Dash in your direction of travel.' },
  { skill: 'Fortify', price: 10, cd: 15, desc: 'Reduce damage by 42% for three seconds.' },
  {
    skill: 'Restore',
    price: 12,
    cd: 15,
    desc: 'Give allies within 10 m and yourself 54 HP and one spare magazine.',
  },
  {
    skill: 'Echo sight',
    price: 16,
    cd: 18,
    needs: 'wings',
    desc: 'Mark foes within 28 m for your squad for six seconds.',
  },
  {
    skill: 'Dome shield',
    price: 20,
    cd: 21,
    needs: 'mantle',
    desc: 'A six-metre ward halves damage for seven seconds.',
  },
]
export const ability = (p) => (p.t ? brood[p.k] : utilities[p.u ?? 0])
export const body = [
  // Rest height including extremities, clearance, hit radius, hit height and eye height, in metres.
  { height: 0.66, r: 0.32, hit: 0.37, h: 0.65, eye: 0.5 },
  { height: 1.6, r: 0.69, hit: 0.81, h: 1.47, eye: 0.997 },
  { height: 1.63, r: 0.42, hit: 0.48, h: 1.19, eye: 0.83 },
  { height: 1.96, r: 0.34, hit: 0.38, h: 0.96, eye: 0.77 },
  { height: 3.54, r: 1.04, hit: 1.19, h: 2.96, eye: 2.05 },
]
export const clearance = (p) => (p.t ? body[p.k].r : 0.42)
export const hitRadius = (p) => p.r || (p.t ? body[p.k].hit : 0.52)
// The same lowering distance drives the sight line, capsule and visible rig.
const fold = [0.135, 0.35, 0.184, 0.223, 0.59, 0.71]
export const stanceDrop = (p) => (p.crouch || 0) * fold[p.t ? p.k : 5]
export const hitHeight = (map, p) =>
  p.h ||
  (!p.t ? 1.92 - stanceDrop(p) : Math.min(body[p.k].h - stanceDrop(p), inDuct(map, p) ? 1.39 : Infinity))
export const brood = [
  {
    name: 'Skitter',
    price: 0,
    gear: 'Talons',
    skill: 'Pounce',
    desc: 'Hold Space to climb and enter vents. Hide for 1s, pounce and strike within 1s for double damage. Hits heal 7 HP.',
    hp: 105,
    speed: 10.8,
    mag: 1,
    damage: 44,
    delay: 11 / 30,
    reload: 0,
    cd: 4,
    reach: 1.87,
  },
  {
    name: 'Ravager',
    gear: 'Mandibles',
    skill: 'Bound',
    needs: 'armor',
    price: 30,
    desc: 'Rush up to 5 m in your movement direction. Close a gap or escape after a strike.',
    hp: 215,
    speed: 7.2,
    mag: 1,
    damage: 67,
    delay: 17 / 30,
    reload: 0,
    cd: 4.5,
    reach: 2.55,
  },
  {
    name: 'Spitter',
    price: 12,
    gear: 'Bile sacs',
    skill: 'Nursing mist',
    desc: 'Spit bile onto marine visors. Heal allies and mend growths within 7 m. Hold E to build faster.',
    hp: 100,
    speed: 8.6,
    mag: 8,
    damage: 25,
    delay: 9 / 30,
    reload: 1.6,
    cd: 11,
    reach: 23,
  },
]
brood.push(
  {
    name: 'Luna',
    gear: 'Moth swarm',
    skill: 'Take flight',
    desc: 'Fly for 6 seconds. Aim up or down to change height. Send moths over cover.',
    hp: 111,
    speed: 9.8,
    mag: 13,
    damage: 26,
    delay: 7 / 30,
    reload: 1.28,
    cd: 13,
    reach: 29,
    needs: 'wings',
    price: 26,
  },
  {
    name: 'Behemoth',
    gear: 'Ivory horns',
    skill: 'Earthbreak',
    desc: 'Slam enemies within 7 m. Maim them for 3 seconds and smash fortifications. Too large for vents.',
    hp: 403,
    speed: 6.38,
    mag: 1,
    damage: 89,
    delay: 21 / 30,
    reload: 0,
    cd: 14,
    reach: 3.33,
    needs: 'mantle',
    price: 48,
  },
)
export const roster = (t) => (t ? brood : kits)
export const role = (p) => (p.t ? brood : kits)[p.k]
export const strideSpeed = (p) =>
  role(p).speed * (p.t ? 0.647 : 0.555) * (p.gear === 'jump' ? 1.18 : p.gear === 'frenzy' ? 1.12 : 1)
export const upgrades = [
  {
    capacitor: { name: 'Ammo rig', cost: 14, desc: '+50% magazine capacity and 35% faster reloads.' },
    jump: { name: 'Jump pack', cost: 22, needs: 'armor', desc: 'Jump again in midair. Run 18% faster.' },
    lance: { name: 'Siege rounds', cost: 26, needs: 'power', desc: 'Deal triple damage to structures.' },
  },
  {
    leech: { name: 'Bloodroot', cost: 14, desc: 'Drain 12 HP on each hit against an enemy.' },
    frenzy: {
      name: 'Quickmolt',
      cost: 22,
      needs: 'armor',
      desc: 'Recover abilities twice as fast. Accelerate by 12%.',
    },
    venom: {
      name: 'Acid glands',
      cost: 26,
      needs: 'power',
      desc: 'Attacks corrode structures for 3 seconds.',
    },
  },
]
export const capacity = (p) => (p.gear === 'capacitor' ? Math.ceil(role(p).mag * 1.5) : role(p).mag)
export const tech = {
  tap: {
    name: 'Drill',
    cost: 18,
    hp: 800,
    r: 1.06,
    h: 2.7,
    desc: 'Harvest lumen and light the nearest 13 m of open passages.',
  },

  sentry: {
    name: 'Sentry',
    cost: 75,
    hp: 390,
    r: 1,
    h: 2.35,
    desc: 'Defends a 23 m radius. Cannot target concealed Brood.',
  },
  gate: { name: 'Spawn gate', cost: 95, hp: 550, r: 1.6, h: 3.3, desc: 'Forward respawns for your team.' },
  well: {
    name: 'Armory',
    cost: 55,
    hp: 320,
    r: 1,
    h: 2.2,
    desc: 'Buy equipment within 4.5 m. Heals 21 HP/s and resupplies within 10 m.',
  },
  power: { name: 'Overcharge', cost: 178, seconds: 62, desc: 'Squad attacks deal 20% more damage.' },
  armor: { name: 'Plating', cost: 176, seconds: 60, desc: 'Grant all allies 35 extra HP.' },
  tracking: {
    name: 'Afterimage',
    cost: 112,
    seconds: 41,
    desc: 'Hold a flashlight on a target for 0.6s to mark it for the squad for 3s.',
  },
  breach: {
    name: 'Decryption',
    cost: 332,
    seconds: 88,
    desc: 'Bypass most hive resistance. Requires research and two working drills.',
  },
  surge: {
    name: 'Med drop',
    cooldown: 12,
    cost: 40,
    desc: 'Heal 100 HP and replenish two spare magazines within 12 m.',
  },
  storm: { name: 'Orbital strike', cooldown: 30, cost: 90, desc: 'After 3 s, deal 200 damage within 8 m.' },
}
// Each lane forks after its first project. Siege research also requires field control.
export const branches = [
  ['power', 'wings', 'sunder'],
  ['armor', 'mantle', 'renew'],
  ['industry', 'hasten', 'reclaim'],
]
Object.assign(tech, {
  wings: {
    name: 'Recon optics',
    cost: 149,
    seconds: 55,
    needs: 'power',
    desc: 'Unlock the Vigil rifle and Echo sight scanner.',
  },
  sunder: {
    name: 'Arc cascade',
    cost: 118,
    seconds: 31,
    needs: 'power',
    desc: 'Shots chain 25% damage to a second enemy within 4 m.',
  },
  mantle: {
    name: 'Heavy industry',
    cost: 233,
    seconds: 93,
    needs: 'armor',
    desc: 'Unlock the Bastion LMG and Dome shield projector.',
  },
  renew: {
    name: 'Field medicine',
    cost: 86,
    seconds: 19,
    needs: 'armor',
    desc: 'Regeneration begins after 3s and heals twice as fast.',
  },
  industry: {
    name: 'Foundry',
    cost: 90,
    seconds: 34,
    desc: 'Drill light reaches 25 m. Double repairs. Support costs −25%.',
  },
  hasten: {
    name: 'Signal tower',
    cost: 104,
    seconds: 22,
    needs: 'industry',
    desc: 'Reduce respawn time to 5s while a forward gate stands.',
  },
  reclaim: {
    name: 'Salvage',
    cost: 96,
    seconds: 26,
    needs: 'industry',
    desc: 'Recover half the value of lost equipment on death.',
  },
})
export function projectCost(team, key) {
  const item = plan(team.t)[key]
  return team.industry && item.hp && key !== 'tap' ? Math.floor(item.cost * 0.75) : item.cost
}
export const relayRadius = { runner: 10, gate: 13, well: 11, sentry: 8 }
export const mutations = {
  runner: {
    name: 'Runner cyst',
    cost: 14,
    hp: 135,
    r: 0.58,
    h: 1.04,
    desc: 'Plant on living tissue. Extend infestation 10 m. Cut links starve the branch.',
  },
  tracking: {
    ...tech.tracking,
    name: 'Blood trail',
    desc: 'A Skitter ambush strike marks its victim for the pack for 6s.',
  },
  wings: { ...tech.wings, name: 'Moon silk', desc: 'Hatch flying Lunas. Strike from above the gantries.' },
  sunder: { ...tech.sunder, name: 'Blight', desc: 'Lash another enemy within 4 m for 25% damage on hit.' },
  mantle: {
    ...tech.mantle,
    name: 'Giant strain',
    desc: 'Grow Behemoths. Crush fortifications and slow clusters of enemies.',
  },
  renew: { ...tech.renew, name: 'Regrowth' },
  industry: {
    ...tech.industry,
    name: 'Spore farm',
    desc: 'Infestation spreads to 25 m. Double repairs. Support costs −25%.',
  },
  hasten: { ...tech.hasten, name: 'Early hatch', desc: 'Respawn in 5s while a Clutch stands.' },
  reclaim: {
    ...tech.reclaim,
    name: 'Husk feast',
    desc: 'Recover half the value of lost forms and evolutions on death.',
  },
  tap: {
    ...tech.tap,
    name: 'Root',
    desc: 'Harvest lumen. Infest 13 m of passages to smother lights, recover faster and speed ambushes.',
  },
  breach: {
    ...tech.breach,
    name: 'Eclipse',
    desc: 'Bypass most core resistance. Requires research and two working roots.',
  },

  sentry: { ...tech.sentry, name: 'Thorn pod', desc: 'Flings thorns at enemies within 17 m.' },
  gate: { ...tech.gate, name: 'Clutch', desc: 'Hatch Brood at this nest.' },
  well: { ...tech.well, name: 'Bloom', desc: 'Heals nearby Brood at 32 HP/s.' },
  power: { ...tech.power, name: 'Frenzy', desc: 'Increase Brood damage by 20%.' },
  armor: { ...tech.armor, name: 'Carapace', desc: 'Grant all allies 35 extra HP and unlock the Ravager.' },
  surge: { ...tech.surge, name: 'Siphon', desc: 'Drain 35 HP from foes and heal allies for 65 HP in 12 m.' },
  storm: { ...tech.storm, name: 'Spore bomb', desc: 'After 2 s, deal 145 damage within 10 m.' },
}
export const plan = (t) => (t ? mutations : tech)
export const roundTime = 24 * 60
export const teamIncome = (rigs) => 0.49 + rigs * 0.99
export const startingLumen = 4
export const personalIncome = (rigs) => rigs * 0.06
export function researchError(team, key) {
  if (team[key]) return 'Already unlocked'
  if (team.project) return 'Research slot busy'
  const needs = tech[key]?.needs
  if (needs && !team[needs]) return 'Requires ' + plan(team.t)[needs].name
  if (key === 'tracking' && !team.rigs) return 'Requires an active well'
  if (key === 'breach' && (!(team.power || team.armor) || team.rigs < 2))
    return 'Requires an upgrade and two active wells'
  return ''
}
export const classCost = (p, k) => roster(p.t)[k].price
export const growth = [1.5, 4, 2.5, 4.5, 7]
export function armoryNear(p, buildings, map) {
  return buildings.find(
    (b) =>
      b.kind === 'well' &&
      !b.t &&
      alive(b) &&
      !b.build &&
      !b.offline &&
      Math.hypot(dist(b, p), p.y || 0) < 4.5 &&
      !blocked(map, p, b, 0, 1.5) &&
      !map.forts.some((f) => hitBox(p.x, 1.35, p.z, b.x - p.x, 0, b.z - p.z, f) < 1),
  )
}
export function fitsForm(map, p, k) {
  const r = body[k].r
  return inBounds(map, p, r) && !map.human.concat(map.forts, map.sites).some((b) => inBox(b, p.x, p.z, r))
}
function purchaseError(p, buildings, map) {
  if (!alive(p)) return 'Wait for respawn'
  if (p.morph) return 'Already evolving'
  if (p.carrying) return 'Deliver the fragment first'
  if (p.hurt > 0) return 'Out of combat in ' + Math.ceil(p.hurt) + 's'
  if (!p.t && !armoryNear(p, buildings, map)) return 'Move within 4.5 m of an active Armory'
  return ''
}
export function quote(p, team, k, u, buildings, map) {
  const kit = roster(p.t)[k],
    utility = utilities[u]
  if (!Number.isInteger(k) || !kit) return { error: 'Unknown selection' }
  if (!Number.isInteger(u) || !utility || (p.t && u !== 0)) return { error: 'Unknown utility' }
  const total = kit.price + utility.price
  const cost = (p.k !== k ? kit.price : 0) + (p.u !== u ? utility.price : 0)
  const need = [kit.needs, utility.needs].find((key) => key && !team[key])
  let error = purchaseError(p, buildings, map)
  if (!error && need) error = 'Requires ' + plan(p.t)[need].name
  if (!error && p.t && (!p.ground || p.dash || p.cling || p.flight || inDuct(map, p)))
    error = 'Find solid ground outside a vent'
  if (!error && p.t && !fitsForm(map, p, k)) error = 'Find more space for this form'
  if (!error && p.lumen < cost) error = 'Needs ' + cost + ' personal lumen'
  return { cost, total, error }
}
export function gearError(p, team, buildings, item, map) {
  const reason = purchaseError(p, buildings, map)
  if (reason) return reason
  if (p.gear) return 'One specialization per life'
  if (item.needs && !team[item.needs]) return 'Requires ' + plan(p.t)[item.needs].name
  if (p.lumen < item.cost) return 'Insufficient personal lumen'
  return ''
}
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const alive = (p) => p.hp > 0
export const inBounds = (m, p, r = 0) =>
  Math.abs(p.x) + r <= m.w && Math.abs(p.z) + r <= m.d && (!m.contours || inside(m.contours, p.x, p.z))
export function inBox(b, x, z, r = 0) {
  const dx = x - b.x,
    dz = z - b.z
  if (b.ux !== undefined)
    return (
      Math.abs(dx * b.ux + dz * b.uz) < b.w / 2 + r - 1e-7 &&
      Math.abs(dz * b.ux - dx * b.uz) < b.d / 2 + r - 1e-7
    )
  return Math.abs(dx) < b.w / 2 + r - 1e-7 && Math.abs(dz) < b.d / 2 + r - 1e-7
}
// Overhead ventilation ducts. Only the wall-climbing lifeform fits through the throat.
export const sill = 3.42,
  ductHeight = sill + 1.14,
  throat = 1.46
export const climbs = (p) => p.t === 1 && p.k === 0
export const eye = 1.58
export const bileSeconds = 2.2
export const inDuct = (map, p) => climbs(p) && map.vents.some((b) => inBox(b, p.x, p.z, 0.319))
export const eyeHeight = (map, p) =>
  p.t ? Math.min(body[p.k].eye - stanceDrop(p), inDuct(map, p) ? 0.83 : Infinity) : eye - stanceDrop(p)
export const obstacles = (map, p) => (climbs(p) ? map.crawls : map.human)
// Each home has a clear side for spawning and, for Vanguard, a supply
// alcove. The two choices per side share a gatehouse well. All measures
// here are in metres, like the final collision geometry.
export const homes = [
  [
    { name: 'Dock A', x: -72, z: 31, dx: 1, dz: 1, yaw: 0.02, lead: [5.33, 7.45, -0.1] },
    { name: 'Uplink', x: -59, z: -28, dx: -1, dz: 1, yaw: -2.68, lead: [-5.33, 6.45, -2.77] },
  ],
  [
    { name: 'Dock B', x: 76, z: -27, dx: -1, dz: 1, yaw: -2.15 },
    { name: 'Med Lab', x: 80, z: 33, dx: -1, dz: 1, yaw: -1.5 },
  ],
]
export function openingBases(index) {
  return homes.map((side, t) => ({ ...side[(index >> t) & 1], t }))
}
// A client may know only its own home. Leave no invisible collider in an
// empty bay while a team is still searching for the opposing stronghold.
export function setBases(map, known) {
  const bases = []
  for (const { x, z, t } of known) bases[t] = { x, z, t }
  if (
    known.length === map.bases.filter(Boolean).length &&
    known.every((b) => map.bases[b.t]?.x === b.x && map.bases[b.t]?.z === b.z)
  )
    return
  map.bases = bases
  const blocks = known.map(({ x, z }) => ({ x, z, w: 5.6, d: 5.6, h: 6.8, home: true }))
  for (const key of ['solids', 'human', 'crawls']) map[key] = map[key].filter((b) => !b.home).concat(blocks)
}
export function arena() {
  const s = 1.25,
    walls = []
  const w = (cols / 2) * s,
    d = (rows / 2) * s
  const vents = [],
    doors = []
  function barrier(x, z, a, b, h, kind, facing) {
    walls.push({ x: x * s, z: z * s, w: a * s, d: b * s, h, kind, ...facing })
  }
  // Bulkheads are built around doorways. Smaller apertures have a narrow duct above head height.
  function partition(axis, at, left, right, gaps) {
    const thick = 4
    const shape = (u, v) =>
      axis
        ? { x: ((u + v) / 2) * s, z: at * s, w: (v - u) * s, d: thick * s }
        : { x: at * s, z: ((u + v) / 2) * s, w: thick * s, d: (v - u) * s }
    let start = left
    for (const [center, span, label] of gaps) {
      const width = label ? span : throat / s
      const lo = center - width / 2,
        hi = center + width / 2
      if (lo > start) walls.push({ ...shape(start, lo), axis, h: 8, kind: 'wall' })
      const opening = { ...shape(lo, hi), axis, label, h: 8 }
      if (!label) vents.push({ ...opening, kind: 'vent' })
      else doors.push(opening)
      start = hi
    }
    if (start < right) walls.push({ ...shape(start, right), axis, h: 8, kind: 'wall' })
  }
  partition(0, -42, -37, 36, [
    [-28, 4.8, 'COOLANT'],
    [-17],
    [-8, 3.6, 'OUTER'],
    [0, 7, 'FUSION'],
    [18, 4.6, 'BIOSPHERE'],
    [32],
  ])
  partition(0, -17, -35, 36, [
    [-32],
    [-22, 4.3, 'COOLANT'],
    [-5, 4.2, 'FUSION'],
    [6],
    [17, 3.6, 'INNER'],
    [27, 5, 'BIOSPHERE'],
  ])
  partition(0, 17, -36, 36.5, [
    [-29, 4.8, 'COOLANT'],
    [-17],
    [-9, 3.6, 'INNER'],
    [3, 4.5, 'FUSION'],
    [19, 4.8, 'BIOSPHERE'],
    [32],
  ])
  partition(0, 42, -35, 38, [
    [-31],
    [-19, 4.6, 'STORAGE'],
    [-4, 6, 'LABS'],
    [6],
    [15.5, 3.6, 'OUTER'],
    [25, 4.3, 'BIOSPHERE'],
  ])
  partition(1, -12, -60, 61, [
    [-54, 4.2, 'UPLINK'],
    [-33],
    [-24, 3.6, 'TRANSIT'],
    [-5, 4, 'FUSION'],
    [10],
    [30, 4, 'STORAGE'],
    [52.5, 4.2, 'DOCK B'],
  ])
  partition(1, 12, -61, 62, [
    [-54, 4.6, 'DOCK A'],
    [-28, 3.6, 'TRANSIT'],
    [-8],
    [7, 4.2, 'FUSION'],
    [24],
    [34, 3.8, 'LABS'],
    [55, 4.4, 'MED LAB'],
  ])
  // The five wells form a cross. Upper doors lead to the causeways
  // around the two central shafts, with a second turn at each landing.
  partition(1, -37, -54, -40, [[-47, 4.6, 'UPLINK']])
  partition(1, -37, -14, 11, [[-7, 5.4, 'COOLANT']])
  partition(1, 38, 40, 55, [[48, 4.5, 'MED LAB']])
  partition(1, 38, -10, 12, [[4, 4.8, 'BIOSPHERE']])
  const shape = outlineOf(s)
  enclose(shape, walls)
  // Angled choir screens, staggered stacks in the archive and buttresses
  // behind the two bases turn the sightlines away from opposite doors.
  for (const [x, z, X, Z] of [
    [-66, -6, -62, -2],
    [66, 5, 62, 1],
    [-65, 27, -62, 24],
    [60, -26, 65, -22],
    [-57, -24.5, -53, -28.5],
    [-48, -26, -45, -29],
    [60, 22, 56, 27],
    [52, 30, 48, 34],
    [-36, -24, -31, -20],
    [-25, -18, -28, -21],
    [30, -32, 35, -27],
    [31, -24, 27, -20],
    [-37, 27, -33, 23],
    [-30, 30, -24, 34],
    [28, 21, 34, 25],
    [25, 29, 30, 34],
    [-39, 4, -35, 1.6],
    [34, -7, 39, -3],
    [-10.5, -1.5, -6.3, -4.3],
    [12, 3, 8, 7],
    [-9, -18, -5, -21],
    [8, 18, 5, 21],
    [-4, -46, 0, -42],
    [5, 41, 9, 45],
  ])
    walls.push(masonry(x * s, z * s, X * s, Z * s, 1.85))
  // Narrow doglegs at Fusion and the two cross passages. The outer
  // shoulders give the defenders cover beside the exits.
  for (const [x, z, w, d] of [
    [-26, -1.7, 7, 2],
    [26, -0.3, 6, 2],
    [-37, 14.75, 4, 1.5],
    [39, -15.1, 6, 2.2],
    [-58, -18, 4, 2],
    [55, 18.3, 8, 2.15],
    [4, -17.5, 8, 2],
    [-4, 17, 9, 2],
    [0, -33.2, 9, 2],
    [0, 33, 9, 2],
  ])
    barrier(x, z, w, d, 8, 'wall')
  // Crooked passages. Opposed entrances never look straight through
  // the loading bays or either cross passage.
  for (const [x, z, w, d] of [
    [-33, -1, 3, 11],

    [-24, 7, 2.4, 6],
    [30, -1, 3, 11],

    [22.45, 7.15, 1.6, 5.7],
    [23, -31, 2.25, 5],
    [-31, 26, 2.6, 4],
    [-22, 21, 6, 2.5],
    [-48, 32, 2.5, 8],
    [21, 26, 2.4, 11],

    [48, 22, 2, 8],

    [9, -34, 3, 7],
    [-10, 30, 3, 7],

    [-61, 18, 7, 2.5],
    [60, -29, 12, 2.5],
  ])
    barrier(x, z, w, d, 8, 'wall')
  // Recessed crawlways run under masonry spurs. Line the entire passage
  // with solid cheeks and keep the two mouths open.
  for (const v of vents) {
    if (v.axis || Math.abs(v.z) === 6 * s || Math.abs(v.z) === 32 * s) continue
    v.w = 10 * s
    const thickness = 0.88 // grid units
    for (const side of [-1, 1])
      barrier(v.x / s, v.z / s + (side * (v.d / s + thickness)) / 2, v.w / s, thickness, 8, 'wall', {
        ductSide: side,
      })
  }
  for (const v of vents) walls.push({ ...v, kind: 'sill', h: sill })
  barrier(-33, -4.2, 4, 5.6, 3, 'bunker')
  barrier(-27, 5, 4, 6, 2.8, 'cargo')
  barrier(28, -3, 6, 5, 2.8, 'cargo')
  barrier(34, 6, 4, 3, 1.15, 'rail')
  barrier(-7, 3, 4, 5, 2.65, 'bunker')
  barrier(8, -4, 4, 4, 2.65, 'cargo')
  barrier(-50, 24, 4, 8, 2.5, 'cargo')
  barrier(-56, -22, 6, 3, 2.45, 'bunker')
  barrier(-30, -29, 8, 4, 3, 'cargo')
  barrier(-28, 22, 7, 4, 2.8, 'bunker')
  barrier(26, -22, 5, 6, 2.65, 'bunker')
  barrier(29, 28, 9, 4, 3, 'cargo')
  barrier(52, -26, 8, 4, 2.6, 'cargo')
  barrier(53, 20, 6, 4, 2.6, 'bunker')
  barrier(5, -22, 5, 3, 1.15, 'rail')
  barrier(-6, 26, 5, 3, 1.15, 'rail')
  // The shafts rise above the six Fusion housings. Their footprints are
  // entirely within the plinths, so the ground routes stay unchanged.
  const graves = walls.filter(
    (b) => b.kind !== 'wall' && b.kind !== 'sill' && b.h > 2 && Math.abs(b.z) < 10 * s,
  )
  for (const grave of graves) {
    const { x, z } = grave
    const scale = 0.74
    for (const i of [-1, 0, 1]) {
      walls.push({
        kind: 'pinnacle',
        x: x + 0.06 + i * 0.88 * scale,
        z: z + 0.017,
        w: 0.64,
        d: 0.64,
        h: (i === 0 ? 11.45 : 9.05) * scale,
      })
    }
  }
  const seals = doors
    .filter((d) => d.label === 'INNER' || d.label === 'OUTER')
    .map((d) => ({ ...d, kind: 'seal', opens: d.label === 'INNER' ? 1 : 2 }))
  walls.push(...seals)
  const points = [
    [-5, -26, 'Coolant'],
    [0, 0, 'Fusion'],
    [5, 25, 'Biosphere'],
    [-56, 0, 'Freight'],
    [56, 0, 'Launch'],
  ].map(([x, z, name], i) => ({ x: x * s, z: z * s, id: 'ABCDE'[i], owner: -1, value: 0, name }))
  const bases = openingBases(0)
  const solids = [...walls, ...bases.map((b) => ({ ...b, w: 5.6, d: 5.6, h: 6.8, home: true }))]
  return {
    w,
    d,
    ...shape,
    walls,
    contacts: [],
    forts: [],
    sites: [],
    solids,
    seals,
    phase: 0,
    shade: [
      ...recesses.map(([x, z, r, depth = r]) => [x * s, z * s, r * s, depth * s]),
      ...vents.map((v) => [v.x, v.z, 6.8 * s]),
    ],
    vents,
    doors,
    crawls: solids.filter((b) => b.kind !== 'sill'),
    human: [...solids.filter((b) => b.kind !== 'sill'), ...vents],
    points,
    bases,
    s,
    rad: 6.4,
    range: 21,
    name: 'Kestrel Station',
  }
}
export const seams = [840, 1900]
export const siegeTime = 21 * 60
export function setPassages(map, phase) {
  if (map.phase === phase) return false
  map.phase = phase
  for (const key of ['walls', 'solids', 'human', 'crawls'])
    map[key] = [...map[key].filter((b) => !b.opens), ...map.seals.filter((b) => b.opens > phase)]
  return true
}
export function connected(map, points, t, p) {
  return (
    dist(map.bases[t], p) <= map.range ||
    points.some((n) => n.owner === t && n.rig === 'online' && dist(n, p) <= map.range)
  )
}
export function canBuild(map, points, buildings, t, kind, p) {
  if (kind === 'tap') {
    const site = points.find((n) => dist(n, p) <= map.rad)
    if (!site || site.owner !== t) return 'Choose a linked well'
    if (buildings.some((b) => alive(b) && b.site === site.id)) return 'Well occupied'
    return ''
  }
  const r = plan(t)[kind].r
  if (
    !inBounds(map, p, r + 1) ||
    map.bridges.some((b) => inBox(b, p.x, p.z, r)) ||
    [...map.walls, ...map.vents, ...map.doors].some((b) => inBox(b, p.x, p.z, r + 0.7))
  )
    return 'Site obstructed'
  if (
    buildings.some((b) => alive(b) && dist(b, p) < r + b.r + 2) ||
    points.some((n) => dist(n, p) < map.rad * 0.73 + r)
  )
    return 'Site occupied'
  if (t)
    return map.sap?.[cell(map, p)] && charge(map, p, map.sap) > 0.24 && charge(map, p) < -0.24
      ? ''
      : 'Plant on living infestation'
  if (!connected(map, points, t, p)) return 'Move closer to a working rig or your base (21 m)'
  return ''
}
// Segment / box entry distance, with a stable parallel-axis case.
export function hitBox(x, y, z, dx, dy, dz, b, pad = 0) {
  if (b.ux !== undefined) {
    const u = x - b.x,
      v = z - b.z
    x = b.x + u * b.ux + v * b.uz
    z = b.z + v * b.ux - u * b.uz
    const a = dx
    dx = a * b.ux + dz * b.uz
    dz = dz * b.ux - a * b.uz
  }
  const ax = 1 / (dx || 1e-9),
    ay = 1 / (dy || 1e-9),
    az = 1 / (dz || 1e-9)
  const x0 = (b.x - b.w / 2 - pad - x) * ax,
    x1 = (b.x + b.w / 2 + pad - x) * ax
  const z0 = (b.z - b.d / 2 - pad - z) * az,
    z1 = (b.z + b.d / 2 + pad - z) * az
  const y0 = -y * ay,
    y1 = (b.h - y) * ay
  const lo = Math.max(0, Math.min(x0, x1), Math.min(z0, z1), Math.min(y0, y1))
  const hi = Math.min(Math.max(x0, x1), Math.max(z0, z1), Math.max(y0, y1))
  return lo <= hi ? lo : Infinity
}
export function blocked(map, a, b, pad = 0.48, y = 0.8) {
  return map.walls.some((box) => hitBox(a.x, y, a.z, b.x - a.x, 0, b.z - a.z, box, pad) < 1)
}

// Conservative horizontal visibility. Ignore low cover and anything less than
// two metres from the eye so a doorway can never hide a nearby opponent.
export function behindWall(walls, eye, target, radius) {
  const dx = target.x - eye.x,
    dz = target.z - eye.z
  const range = Math.hypot(dx, dz)
  if (range < radius + 2) return false
  for (const wall of walls) {
    const hit = hitBox(eye.x, 2, eye.z, dx, 0, dz, wall)
    if (hit >= 1 - radius / range) continue
    const x = (-dz / range) * radius,
      z = (dx / range) * radius
    if (
      hitBox(eye.x, 2, eye.z, dx + x, 0, dz + z, wall) < 1 &&
      hitBox(eye.x, 2, eye.z, dx - x, 0, dz - z, wall) < 1
    )
      return true
  }
  return false
}
// Only linked infrastructure and allied scouts relay contacts to the commander.
export function spotted(map, observers, target) {
  if (target.kind === 'core' || target.site) return true
  for (const q of observers) {
    if (!alive(q) || q.build > 0 || q.offline) continue
    const range = q.kind ? (q.kind === 'core' ? 20 : q.kind === 'sentry' ? 23 : 12) : 31
    if (dist(q, target) > range) continue
    if (!blocked(map, q, target, 0, 1.36)) return true
  }
  return false
}
// Encode the actual outward normal in quarter turns, preserving the old
// cardinal codes. The feet and server rig pivot at the point of contact.
export function perch(map, p) {
  if (!p.t || p.k !== 0 || p.dash > 0 || inDuct(map, p)) return 0
  let nearest = 0.53,
    normal = 0
  for (const b of map.walls) {
    if ((b.kind !== 'wall' && b.kind !== 'sill') || !inBox(b, p.x, p.z, 0.53)) continue
    const c = b.ux ?? 1,
      s = b.uz ?? 0
    const u = (p.x - b.x) * c + (p.z - b.z) * s
    const v = (p.z - b.z) * c - (p.x - b.x) * s
    const end = Math.abs(u) - b.w / 2,
      face = Math.abs(v) - b.d / 2
    const gap = Math.max(end, face)
    if (gap < 0.28 || gap >= nearest) continue
    nearest = gap
    const nx = end >= face ? Math.sign(u) * c : -Math.sign(v) * s
    const nz = end >= face ? Math.sign(u) * s : Math.sign(v) * c
    normal = 2 - (Math.atan2(nx, nz) * 2) / Math.PI || 4
  }
  if (normal) p.grip = nearest
  return normal
}
export function move(map, p, dt, first = true) {
  if (p.morph) return
  if (dt > 1 / 119) {
    move(map, p, dt / 2, first)
    move(map, p, dt / 2, false)
    return
  }
  const input = p.input,
    kit = role(p)
  const low = input.crouch && p.ground && !p.flight && !p.cling && !p.dash && !input.jump
  p.crouch = clamp((p.crouch || 0) + (low ? 5.6 : -4.9) * dt, 0, 1)
  // Grounded quiet walking has its own stride. Do not compound its
  // slowdown with crouching, sight use or partial analog deflection.
  p.walking = !!(input.sneak && !input.crouch && p.ground && !p.flight && !p.cling && !p.dash && !input.jump)
  const pace = p.walking ? Math.min(1, 0.61 / Math.max(0.01, Math.hypot(input.f || 0, input.r || 0))) : 1
  const speed =
    p.dash > 0
      ? 21
      : strideSpeed(p) *
        (1 - 0.58 * p.crouch) *
        (p.carrying ? 0.8 : 1) *
        (!p.t && p.ground && p.y < 0.1 ? 1 - 0.08 * Math.max(0, -charge(map, p)) : 1) *
        (p.slow > 0 ? 0.52 : 1) *
        (sprint(p) ? (p.t ? 1.14 : 1.32) : Math.min(pace, input.aim ? 0.57 : !p.t && p.reload ? 0.82 : 1)) *
        (p.t ? 1 : input.f < 0 ? 0.72 : !input.f ? 0.83 : 1)
  const f = input.f || 0,
    r = input.r || 0
  const v = speed / Math.max(1, Math.hypot(f, r)),
    sin = Math.sin(p.yaw),
    cos = Math.cos(p.yaw)
  const targetX = (f * sin + r * cos) * v,
    targetZ = (r * sin - f * cos) * v
  // First-order response makes traction independent of the display clock.
  // A grounded stop is quick. In air the player retains some lateral speed.
  const mass = p.t ? [0.64, 1.02, 0.97, 0.71, 1.48][p.k] : weight[p.k]
  const grip = p.ground || p.cling ? (f || r ? 14.5 : 21) / mass : p.flight ? 10 : p.t ? 5 : 2.8
  const follow = 1 - Math.exp(-dt * grip)
  const vx = p.vx || 0,
    vz = p.vz || 0
  const dx = p.dash > 0 ? p.dx * speed : targetX + ((vx - targetX) * follow) / (dt * grip || 1)
  const dz = p.dash > 0 ? p.dz * speed : targetZ + ((vz - targetZ) * follow) / (dt * grip || 1)
  p.vx = p.dash > 0 ? p.dx * kit.speed : vx + (targetX - vx) * follow
  p.vz = p.dash > 0 ? p.dz * kit.speed : vz + (targetZ - vz) * follow
  p.grace = p.ground ? 0.084 : Math.max(0, (p.grace || 0) - dt)
  p.buffer = first && input.jump ? 0.112 : Math.max(0, (p.buffer || 0) - dt)
  if (
    p.buffer > 0 &&
    (p.grace > 0 || (p.gear === 'jump' && !p.doubled)) &&
    !inDuct(map, p) &&
    !p.flight &&
    !p.dash
  ) {
    if (!p.grace) p.doubled = true
    else if (p.ground && (f || r)) {
      // A planted takeoff can push off the floor. Reversing in flight
      // requires taking the existing momentum out first.
      const drive = Math.max(0, 0.79 - Math.hypot(p.vx, p.vz) / speed)
      p.vx += drive * targetX
      p.vz += drive * targetZ
    }
    p.buffer = p.grace = 0
    p.vy = p.t ? [8.8, 8.45, 7.4, 8.9, 6.7][p.k] : p.gear === 'jump' ? 8.8 : 7.92
    p.ground = false
  }
  p.vy -= 23 * dt
  if (p.flight > 0 && !inDuct(map, p)) {
    const height = map.doors.some((b) => inBox(b, p.x, p.z, 0.56)) ? 2.38 : groundAt(map, p.x, p.z) + 4.55
    p.vy = clamp((height + Math.min(0, p.pitch) * 5 - p.y) * 4, -7, 8)
  }
  p.cling = input.climb ? perch(map, p) : 0
  if (p.cling) {
    const entrance = map.vents.find(
      (b) =>
        inBox(b, p.x, p.z, 0.57) &&
        Math.abs(b.axis ? p.x - b.x : p.z - b.z) < throat * 0.5 - clearance(p) - 0.001,
    )
    if (entrance) {
      // Feed the last few centimetres onto the ledge even if the player
      // reaches it sideways from an adjacent face above the opening.
      p.vy = clamp((sill + 0.03 - p.y) / dt, -6, 6)
      if (p.y >= sill && p.y <= sill + 0.05) p.cling = 0
    } else p.vy = Math.min(6, Math.max(0, 4.25 - p.y) * 6)
  }
  // Ride a rising platform even if its next construction layer was
  // applied under our feet between two movement samples.
  for (const site of map.sites.concat(map.forts)) {
    if (site.h > p.y && inBox(site, p.x, p.z, clearance(p) - 0.001)) {
      p.y = site.h
      p.vy = Math.max(0, p.vy)
    }
  }
  const prevY = p.y
  const diving = p.dash > 0 && inDuct(map, p)
  p.y += (p.vy + (p.flight || p.cling ? 0 : 11.5 * dt)) * dt
  const radius = clearance(p)
  const staticBoxes = climbs(p) && prevY <= ductHeight - body[0].height ? map.solids : map.human
  const solids = map.forts.length || map.sites.length ? staticBoxes.concat(map.forts, map.sites) : staticBoxes
  const startX = p.x,
    startZ = p.z
  let floor = 0
  p.x = clamp(p.x + dx * dt, -map.w + radius, map.w - radius)
  for (const b of solids)
    if (b.ux === undefined && b.h > prevY + 0.001 && inBox(b, p.x, p.z, radius)) {
      p.x = b.x + (Math.sign(startX - b.x) || -Math.sign(dx) || 1) * (b.w / 2 + radius)
      p.vx = 0
    }
  p.z = clamp(p.z + dz * dt, -map.d + radius, map.d - radius)
  for (const b of solids)
    if (b.ux === undefined && inBox(b, p.x, p.z, radius)) {
      if (b.h > prevY + 0.001) {
        p.z = b.z + (Math.sign(startZ - b.z) || -Math.sign(dz) || 1) * (b.d / 2 + radius)
        p.vz = 0
      } else floor = Math.max(floor, b.h)
    }
  // Separate in the wall's local frame and preserve momentum along
  // its tangent. A second pass resolves corners shared with a bulkhead.
  for (let pass = 0; pass < 2; pass++) {
    let slid = false
    for (const b of solids) {
      if ((!pass && b.ux === undefined) || b.h <= prevY + 0.001 || !inBox(b, p.x, p.z, radius)) continue
      const a = b.ux ?? 1,
        c = b.uz ?? 0
      const u = (p.x - b.x) * a + (p.z - b.z) * c,
        v = (p.z - b.z) * a - (p.x - b.x) * c
      const ex = b.w / 2 + radius - Math.abs(u),
        ez = b.d / 2 + radius - Math.abs(v)
      const side = Math.sign(ex < ez ? u : v) || 1
      const nx = side * (ex < ez ? a : -c),
        nz = side * (ex < ez ? c : a)
      p.x += nx * Math.min(ex, ez)
      p.z += nz * Math.min(ex, ez)
      const impulse = Math.min(0, p.vx * nx + p.vz * nz)
      p.vx -= impulse * nx
      p.vz -= impulse * nz
      slid = true
    }
    if (!slid) break
  }
  // Each substep is at most 17.7 cm. Slide along a living opponent without
  // pushing them or letting a teammate block a doorway. The client uses the
  // same contact rule while predicting and replaying its own movement.
  for (const q of map.contacts) {
    if (!q.hp || q.t === p.t) continue
    const x = startX - q.x,
      z = startZ - q.z
    if (Math.abs(x) > 2.4 || Math.abs(z) > 2.4) continue
    const limit = radius + clearance(q)
    const sx = p.x - startX,
      sz = p.z - startZ
    const closing = -(sx * x + sz * z)
    if (closing <= 0 || (x + sx) ** 2 + (z + sz) ** 2 >= limit ** 2) continue
    if (q.y >= p.y + hitHeight(map, p) || p.y >= q.y + hitHeight(map, q)) continue
    const separation = Math.hypot(x, z)
    const nx = x / separation,
      nz = z / separation
    // Already overlapping on landing? Allow the player to move away.
    const stop = closing / separation - Math.max(0, separation - limit)
    const px = p.x + nx * stop,
      pz = p.z + nz * stop
    if (
      p.dash ||
      Math.abs(px) > map.w - radius ||
      Math.abs(pz) > map.d - radius ||
      solids.some((b) => b.h > prevY + 0.001 && inBox(b, px, pz, radius - 0.0001)) ||
      map.contacts.some(
        (b) =>
          b !== q &&
          b.hp &&
          b.t !== p.t &&
          b.y < p.y + hitHeight(map, p) &&
          p.y < b.y + hitHeight(map, b) &&
          (px - b.x) ** 2 + (pz - b.z) ** 2 <
            Math.min((radius + clearance(b)) ** 2, (startX - b.x) ** 2 + (startZ - b.z) ** 2) - 1e-8,
      )
    ) {
      p.x = startX
      p.z = startZ
      p.dash = p.vx = p.vz = 0
      break
    }
    p.x = px
    p.z = pz
    const impulse = Math.min(0, p.vx * nx + p.vz * nz)
    p.vx -= nx * impulse
    p.vz -= nz * impulse
  }
  if (inDuct(map, p)) {
    // The ledge carries the feet. Keep the jump/pounce impulse out of the roof.
    if (p.vy > 0) p.vy = 0
    p.y = clamp(p.y, sill, ductHeight - body[0].height)
    floor = Math.max(floor, sill)
    p.cling = 0
  }
  if (diving && !inDuct(map, p)) {
    p.vy = clamp(Math.sin(p.pitch) * 18, -15, 5)
    p.grace = 0
  }
  if (map.doors.some((b) => inBox(b, p.x, p.z, 0.4)) && p.y > 2.59) {
    p.y = 2.59
    p.vy = 0
  }
  const deck = groundAt(map, p.x, p.z)
  floor = Math.max(floor, deck)
  if (p.ground && p.vy <= 0 && prevY > 0 && prevY - floor < 0.08) p.y = floor
  p.ground = p.y <= floor
  if (p.ground) {
    p.doubled = false
    p.y = floor
    p.vy = 0
  }
  p.walk = dt > 0 ? Math.hypot(p.x - startX, p.z - startZ) / dt : 0
  p.dash = Math.max(0, p.dash - dt)
}
