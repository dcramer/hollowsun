import { opening } from './strategy.js'
import { setIntent, steer } from './tactics.js'
import { meleeContact } from './melee.js'
import { Infestation } from './infestation.js'
import { launch, advanceRounds, bodyEntry } from './rounds.js'
import { playerContact, resetPose, updatePose, posePhase, rememberPose } from './hitboxes.js'
import { multiplier } from '../public/zones.js'
import { concealed, rooted } from '../public/scouting.js'
import { swing } from '../public/pendulums.js'
import {
  works,
  workNear,
  footprint,
  siteError,
  siteBoxes,
  buildTime,
  constructionHeight,
} from '../public/fieldworks.js'
import { deckHit } from '../public/layout.js'
import { Survey } from './sight.js'
import { spit, advanceSpores } from './spores.js'
import { extract } from './fragments.js'
import {
  arena,
  openingBases,
  setBases,
  teamSize,
  startingLumen,
  ability,
  hitRadius,
  hitHeight,
  ductHeight,
  seams,
  siegeTime,
  setPassages,
  roster,
  quote,
  fitsForm,
  growth,
  armoryNear,
  classCost,
  utilities,
  projectCost,
  alive,
  clamp,
  dist,
  eyeHeight,
  gearError,
  role,
  brood,
  plan,
  capacity,
  upgrades,
  teamIncome,
  personalIncome,
  researchError,
  hitBox,
  connected,
  canBuild,
  inBounds,
  tech,
  roundTime,
  inBox,
  move,
  blocked,
} from '../public/world.js'
import { navigation, think, automate, reconsider } from './ai.js'

const names =
  'Kestrel Dune Vesper Comet Cinder Drift Nomad Jinx Tempest Halo Ibis Atlas Nova Rook Ash Talon Vega Pyre Helix Coda Aster Pike Fable Onyx Lynx Copper Fuse Scout Echo Mica Vex Storm'.split(
    ' ',
  )
const rnd = (n) => Math.round(n * 100) / 100
const timers = [
  'ambush',
  'noise',
  'safe',
  'cd',
  'shield',
  'reload',
  'cool',
  'hurt',
  'flight',
  'slow',
  'marked',
]
// Each combination of occupied home rooms and open gates has its own graph.
const graphCache = new Map()
let stationary
const blankTeam = (t) => ({
  t,
  deliveries: 0,
  funds: 84,
  rigs: 0,
  project: null,
  breach: false,
  commander: 0,
  power: false,
  armor: false,
  score: 0,
  storm: 0,
  surge: 0,
})
export class Game {
  // Prepare all four clearances before accepting clients. Opening the
  // side passages during a fight must never stall another room's clock.
  static prepareRoutes() {
    stationary = Array.from({ length: 4 }, () => new Map())
    for (let index = 0; index < 4; index++) {
      const preview = new Game(teamSize, false, () => index)
      for (let phase = 1; phase <= seams.length; phase++) preview.openPaths(phase)
    }
    stationary = undefined
  }
  constructor(size = teamSize, bots = true, chooseOpening = () => Math.floor(Math.random() * 4)) {
    if (size !== teamSize) throw new RangeError('Matches are 5v5')
    this.size = size
    this.bots = bots
    this.chooseOpening = chooseOpening
    this.map = arena()
    this.players = []
    this.serial = 1
    this.round = 0
    this.reset()
  }
  openPaths(phase) {
    setPassages(this.map, phase)
    this.pilotSight = { walls: [...this.map.walls, ...this.map.vents] }
    const key = this.opening + '/' + this.map.phase
    if (!graphCache.has(key)) {
      graphCache.set(
        key,
        [
          [this.map.human, 0.48],
          [this.map.crawls, 0.35],
          [this.map.human, 0.75],
          [this.map.human, 1.1],
        ].map(([walls, pad], i) => navigation({ ...this.map, walls }, pad, stationary?.[i])),
      )
    }
    this.routes = graphCache.get(key)
    for (const p of this.players) p.path = null
  }
  reset() {
    this.harvest = 0
    this.map.forts = []
    this.map.sites = []
    this.relic = null
    this.opening = this.sideSwap ? this.sideSwap.next(this) : this.chooseOpening()
    const starts = openingBases(this.opening)
    setBases(this.map, starts)
    this.openPaths(0)
    this.surveys = [new Survey(this.map, 0), new Survey(this.map, 1)]
    this.round++
    this.time = 0
    this.first = 0
    this.nextAI = 6
    this.nextScout = 0
    this.previous = this.end?.reports
    this.end = null
    // Keep live totals separate from replicated team and survey state.
    this.totals = [0, 1].map(() => ({
      kills: 0,
      firstRig: null,
      firstRaid: null,
      firstPaid: null,
      breach: null,
      minHumans: this.size,
    }))
    this.teams = [blankTeam(0), blankTeam(1)]
    this.events = []
    this.spores = []
    this.rounds = []
    this.effects = []
    this.points = structuredClone(this.map.points)
    this.trip = this.points.map(() => 0)
    const hp = 1800 + this.size * 155
    this.cores = starts.map((pos) => ({
      ...pos,
      id: this.serial++,
      hp,
      max: hp,
      r: 3,
      h: 6.8,
      kind: 'core',
    }))
    this.infestation = new Infestation(this.map)
    const { hp: health, h, r } = tech.well
    this.buildings = [
      ...this.cores,
      {
        id: this.serial++,
        t: 0,
        kind: 'well',
        home: true,
        x: this.cores[0].x + this.cores[0].dx * 7,
        z: this.cores[0].z + this.cores[0].dz * 6.1,
        h,
        r,
        hp: health,
        max: health,
      },
    ]
    this.infestation.update(this, 0)
    this.map.sites = siteBoxes(this.buildings)
    for (const p of this.players) this.initialize(p)
    if (this.bots) for (let t = 0; t < 2; t++) while (this.count(t) < this.size) this.add(t, null)
    this.plans = [opening(this, 0), opening(this, 1)]
  }
  count(t, humans = false) {
    return this.players.filter((p) => p.t === t && (!humans || !p.bot)).length
  }
  add(t, name) {
    const bot = !name
    if (!bot && this.count(t, true) >= this.size) return
    const old = this.players.find((p) => p.t === t && p.bot)
    if (!bot && old) this.players.splice(this.players.indexOf(old), 1)
    let slot = 0
    while (this.players.some((p) => p.slot === slot && p.t === t)) slot++
    const index = t + slot * 2
    const p = {
      t,
      bot,
      slot,
      id: this.serial++,
      name:
        name || names[index % names.length] + (index >= names.length ? Math.floor(index / names.length) : ''),
    }
    this.players.push(p)
    this.initialize(p)
    return p
  }
  remove(p) {
    const team = this.teams[p.t]
    if (team.commander === p.id) team.commander = 0
    this.players.splice(this.players.indexOf(p), 1)
    for (const b of this.map.forts) if (b.owner === p.id) b.hp = 0
    if (this.bots) this.add(p.t, null)
  }
  initialize(p) {
    Object.assign(p, {
      kills: 0,
      deaths: 0,
      caps: 0,
      deliveries: 0,
      carrying: false,
      lastInput: 0,
      order: null,
      detour: null,
      lumen: startingLumen,

      paid: 0,
      nextBuy: 0,
      gear: null,
      lost: 0,
      seq: 0,
    })
    this.spawn(p, true)
  }
  // Reserve each bot's preferred role before buying passives. A specialist
  // may field a cheaper role while its advanced research is still pending.
  preference(p) {
    const team = this.teams[p.t]
    // Stop spending on stopgaps once the unlock is in progress.
    if (p.slot === 1 && team.project?.kind === 'mantle') return [4, 0]
    if (p.slot === 2 && team.project?.kind === 'wings') return [3, p.t ? 0 : 3]
    if (p.t)
      return [
        [0, 0],
        [team.mantle ? 4 : 0, 0],
        [team.wings ? 3 : 2, 0],
        [team.armor ? 1 : 0, 0],
        [2, 0],
      ][p.slot]
    return [
      [0, 0],
      [team.mantle ? 4 : 1, 0],
      [team.wings ? 3 : 0, team.wings ? 3 : 0],
      [2, 1],
      [0, team.mantle ? 4 : 2],
    ][p.slot]
  }
  spawn(p, home = false) {
    resetPose(p)
    p.call = null
    const t = p.t,
      core = this.cores[t]
    const gate =
      !home &&
      this.buildings.find((b) => b.t === t && b.kind === 'gate' && alive(b) && !b.offline && !b.build)
    const base = gate || core
    const gap = 0.7
    let x, z
    for (let i = 0; i < 30; i++) {
      const a = i ? (Math.random() - 0.5) * 3.4 : ((p.slot * 2.41 + 1.5) % 3) - 1.5,
        r = base.r + 1.6 + Math.random() * 1.8
      x = base.x + Math.cos(a) * r * core.dx
      z = base.z + Math.sin(a) * r * core.dz
      if (
        inBounds(this.map, { x, z }, gap) &&
        !this.map.human.concat(this.map.forts, this.map.sites).some((b) => inBox(b, x, z, gap))
      )
        break
      x = base.x
      z = base.z
    }
    // Drop players to the side of the core, looking through the nearest doorway.
    let yaw = Math.atan2(-x, z)
    if ((!p.bot || (!t && p.lumen >= 10)) && !gate) {
      for (let i = 0; i < 5; i++) {
        const lane = (p.slot + i) % 5
        // Stagger the lead marine beside the rack, with space to deploy
        // a first barricade clear of both the core and the rest of the squad.
        const [dx, dz, facing] = (lane === 0 && core.lead) || [
          core.dx * 4.13,
          core.dz * (3.65 + lane * 1.24),
          core.yaw,
        ]
        const entry = { x: core.x + dx, z: core.z + dz }
        if (
          !inBounds(this.map, entry, 0.65) ||
          this.map.human.concat(this.map.forts, this.map.sites).some((b) => inBox(b, entry.x, entry.z, gap))
        )
          continue
        if (this.players.some((q) => q !== p && alive(q) && dist(q, entry) < 1.15)) continue
        x = entry.x
        z = entry.z
        yaw = facing
        if (!p.bot) {
          // The same door subtends a different angle from each slot. Find
          // the smallest turn that clears the Armory and the door jamb.
          const laneMap = { walls: this.map.human.concat(this.map.sites, this.map.forts) }
          for (let j = 0; j <= 24; j++) {
            const angle = facing + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.09
            if (!blocked(laneMap, entry, { x: x + 5 * Math.sin(angle), z: z - 5 * Math.cos(angle) }, 0.42)) {
              yaw = angle
              break
            }
          }
        }
        break
      }
    }
    const k = 0,
      max = roster(t)[0].hp + (this.teams[t].armor ? 35 : 0)
    Object.assign(p, {
      u: 0,
      paid: 0,
      form: 0,
      morph: 0,
      gear: null,
      nextBuy: 0,
      stalk: 0,
      ambush: 0,
      noise: 0,
      cling: 0,
      flight: 0,
      slow: 0,
      marked: 0,
      illuminated: 0,
      carrying: false,
      x,
      z,
      y: 0,
      vy: 0,
      vx: 0,
      vz: 0,
      buffer: 0,
      grace: 0,
      ground: true,
      k,
      max,
      hp: max,
      yaw,
      doubled: false,
      pitch: 0,
      ammo: role({ t, k }).mag,
      reserve: role({ t, k }).reserve || 0,
      vision: false,
      visor: null,
      walk: 0,
      crouch: 0,
      safe: 2.5,
      cd: 0,
      shield: 0,
      reload: 0,
      dash: 0,
      cool: 0,
      swingSide: false,
      bloom: 0,
      hurt: 0,
      purge: 0,
      dead: 0,
      input: {},
      path: null,
      goal: null,
      focus: null,
      intent: null,
      fallback: null,
      lane: null,
      sighting: null,
      recoverAt: 0,
      waitUntil: 0,
      trackAt: 0,
      speedX: 0,
      speedZ: 0,
      think: Math.random() * 0.2,
    })
  }
  refit(p, k, u, total) {
    if (total > 0) this.totals[p.t].firstPaid ??= Math.round(this.time)
    p.paid = total
    p.u = u
    if (k === p.k) return
    const hp = p.hp / p.max
    p.stalk = p.ambush = p.cling = p.shield = p.flight = p.dash = 0
    p.k = k
    p.intent = p.fallback = p.lane = p.sighting = null
    p.think = 0
    p.max = role(p).hp + (this.teams[p.t].armor ? 35 : 0)
    p.hp = Math.ceil(hp * p.max)
    p.ammo = capacity(p)
    p.reserve = role(p).reserve || 0
    p.reload = 0
    p.path = null
  }
  updateGrowth(p, dt) {
    p.input = {}
    for (const key of timers) p[key] = Math.max(0, p[key] - dt)
    p.morph -= dt
    if (p.morph > 1e-6) return
    const k = p.form,
      price = classCost(p, k)
    p.form = p.morph = 0
    if (!fitsForm(this.map, p, k)) {
      p.lumen = Math.min(60, p.lumen + price)
      this.events.push(['crowded', p.id])
      return
    }
    this.refit(p, k, 0, price)
  }
  signal(p, msg) {
    const { t } = p
    if (msg.type === 'help') {
      if (!alive(p) || p.morph || this.teams[t].commander === p.id) return 'Request help from the field'
      if (p.call) return 'Your request is still active'
      const site = this.points.find((n) => n.owner === t && !n.rig && dist(p, n) <= this.map.rad)
      const work = workNear(p, this.buildings, this.map)
      const text = site
        ? (t ? 'Root' : 'Drill') + ' needed at ' + site.name
        : p.hp < p.max / 2
          ? 'Need healing'
          : !t && !p.reserve
            ? 'Need ammo'
            : work
              ? work.build
                ? 'Help build'
                : 'Help repair'
              : 'Need backup'
      p.call = { from: p.id, x: rnd(p.x), y: rnd(p.y), z: rnd(p.z), text, until: this.time + 10 }
      this.events.push(['radio', t, p.name, text, p.id])
      return
    }
    const ally = this.players.find((q) => q.id === msg.from && q.t === t && q !== p)
    if (!ally?.call || ally.call.by || ally.call.until !== msg.until) return 'Request closed'
    ally.call.by = p.id
    this.events.push(['radio', t, p.name, 'Copy, ' + ally.name])
  }
  command(p, msg) {
    if (this.end) return
    const t = p.t,
      team = this.teams[t]
    if (msg.type === 'fortify') return this.fortify(p, msg.yaw)
    if (msg.type === 'help' || msg.type === 'ack') return this.signal(p, msg)
    if (msg.type === 'buy') return this.buy(p, msg.gear)
    if (msg.type === 'kit') {
      if (msg.queue) return 'Spawn orders are unavailable'
      const k = msg.k,
        u = msg.u ?? p.u
      const { error, cost, total } = quote(p, team, k, u, this.buildings, this.map)
      if (error) return error
      if (msg.cost !== undefined && msg.cost !== cost) return 'Equipment changed. Check the price again.'
      if (k === p.k && u === p.u) return
      p.lumen -= cost
      if (t) {
        p.form = k
        p.morph = growth[k]
        p.input = {}
        p.safe = p.stalk = p.ambush = 0
        p.walk = p.vx = p.vy = p.vz = 0
        p.speedX = p.speedZ = p.crouch = p.buffer = 0
      } else this.refit(p, k, u, total)
      return
    }
    if (msg.type === 'command') {
      if (team.commander && team.commander !== p.id) return 'Command already occupied'
      const leave = team.commander === p.id
      team.commander = leave ? 0 : p.id
      p.input = {}
      p.intent = p.fallback = p.lane = p.sighting = null
      p.think = 0
      this.events.push(['command', t, p.name, leave])
      return
    }
    if (team.commander !== p.id) return 'You need command access'
    const { x, z, kind } = msg
    if (!Number.isFinite(x) || !Number.isFinite(z) || !inBounds(this.map, { x, z })) return 'Outside map'
    if (kind === 'order') {
      if (!Array.isArray(msg.ids)) return
      if ((t ? this.map.crawls : this.map.human).some((b) => inBox(b, x, z, 0.46)))
        return 'Order on open ground'
      const ids = new Set(msg.ids)
      for (const ally of this.players)
        if (ally.t === t && (!ids.size || ids.has(ally.id))) {
          ally.order = { x, z, until: this.time + 28 }
          ally.path = null
        }
      this.events.push(['order', t, x, z])
      return
    }
    return this.action(t, kind, { x, z })
  }
  fortify(p, yaw) {
    if (!Number.isFinite(yaw) || !alive(p) || this.teams[p.t].commander === p.id)
      return 'Deploy from the field'
    const f = footprint(p, yaw)
    const error = siteError(this.map, this, p, f)
    if (error) return error
    const owned = this.map.forts.filter((b) => b.owner === p.id && alive(b))
    if (owned.length >= 2) owned[0].hp = 0
    p.lumen -= works[p.t].cost
    p.safe = 0
    const b = { ...f, fullHeight: f.h, id: this.serial++, build: buildTime.cover, hp: f.max * 0.55 }
    b.h = constructionHeight(b)
    this.buildings.push(b)
    this.map.forts = this.buildings.filter((b) => b.kind === 'cover' && alive(b))
    this.events.push(['built', p.id, p.t])
  }
  buy(p, key) {
    if (typeof key !== 'string' || !Object.hasOwn(upgrades[p.t], key)) return 'Unknown gear'
    const item = upgrades[p.t][key],
      team = this.teams[p.t]
    const error = gearError(p, team, this.buildings, item, this.map)
    if (error) return error
    p.lumen -= item.cost
    p.gear = key
    p.ammo = capacity(p)
    this.events.push(['buy', p.id, key])
  }
  action(t, kind, pos) {
    if (typeof kind !== 'string' || !Object.hasOwn(plan(t), kind)) return 'Unknown action'
    const def = plan(t)[kind],
      team = this.teams[t]
    const cost = projectCost(team, kind)
    if (team.funds < cost) return 'Insufficient team lumen'
    if (team[kind]) return 'Unavailable'
    if (def.hp) {
      const error = canBuild(this.map, this.points, this.buildings, t, kind, pos)
      if (error) return error
      if (
        kind !== 'tap' &&
        kind !== 'runner' &&
        this.buildings.filter(
          (b) =>
            b.t === t &&
            !b.home &&
            b.kind !== 'core' &&
            b.kind !== 'tap' &&
            b.kind !== 'cover' &&
            b.kind !== 'runner',
        ).length >= 8
      )
        return 'Structure limit reached'
      if (kind === 'runner' && this.buildings.filter((b) => b.kind === 'runner' && alive(b)).length >= 10)
        return 'Runner limit reached'
      const site = kind === 'tap' ? this.points.find((n) => dist(n, pos) <= this.map.rad) : null
      const hp = site ? def.hp + this.size * 71 : def.hp
      const b = {
        x: site?.x ?? pos.x,
        z: site?.z ?? pos.z,
        site: site?.id,
        build: buildTime[kind],
        t,
        id: this.serial++,
        kind,
        hp: hp * 0.55,
        max: hp,
        cool: 1,
        r: def.r,
        fullHeight: def.h,
      }
      b.h = constructionHeight(b)
      this.buildings.push(b)
      this.map.sites = siteBoxes(this.buildings)
    } else if (def.seconds) {
      const error = researchError(team, kind)
      if (error) return error
      team.project = { kind, left: def.seconds }
    } else {
      team[kind] = def.cooldown
      this.effects.push({ kind, t, ...pos, time: kind === 'storm' ? (t ? 2 : 3) : 0.65 })
      if (kind === 'surge') {
        this.heal(pos, t, 12, t ? 65 : 100)
        if (!t) this.supply(pos, 12, 2)
        if (t) for (const p of this.players) if (!p.t && dist(p, pos) < 12) this.damage(p, 35)
      }
    }
    team.funds -= cost
    this.events.push([def.seconds ? 'research' : 'tech', t, kind, pos?.x, pos?.z])
  }
  supply(pos, r, magazines) {
    for (const p of this.players) {
      if (!p.t && alive(p) && dist(pos, p) < r && !blocked(this.map, pos, p, 0, 1.4))
        p.reserve = Math.min(role(p).reserve, p.reserve + capacity(p) * magazines)
    }
  }
  heal(pos, t, r, hp) {
    for (const p of this.players)
      if (p.t === t && alive(p) && dist(pos, p) < r) p.hp = Math.min(p.max, p.hp + hp)
  }
  damage(q, n, killer, gear = killer?.gear) {
    if (!alive(q) || q.safe > 0) return
    if (!q.kind && this.effects.some((e) => e.kind === 'ward' && e.t === q.t && dist(q, e) <= 6)) n *= 0.5
    n *= q.shield > 0 ? (q.t ? 0.8 : 0.58) : 1
    // Deep strikes require sustained pressure. Research lowers the base shield.
    if (killer?.name) {
      if (q.kind && gear === 'lance') n *= 3
      if (q.kind && gear === 'venom') {
        q.acid = 3
        q.acidTeam = killer.t
      }
      if (!q.kind && alive(killer) && gear === 'leech') killer.hp = Math.min(killer.max, killer.hp + 12)
    }
    if (q.kind === 'core') {
      const attacking = this.teams[1 - q.t]
      // The free wall climber raids extraction at full strength. A shielded
      // core resists its light talons until the team invests in Eclipse.
      if (killer?.t === 1 && !killer.kind && killer.k === 0 && !attacking.breach && this.time < siegeTime)
        n *= 0.5
      n *= this.time >= siegeTime ? 1 : attacking.breach ? 0.78 : 0.1
      if (killer?.name && dist(q, killer) > 13 && this.time < siegeTime) n *= 0.24
    }
    if ((q.kind === 'core' || q.site) && (!q.alert || q.alert < this.time)) {
      this.events.push(['alert', q.t, q.site || q.kind])
      q.alert = this.time + 12
    }
    if (q.kind === 'core' && n > 0) this.totals[1 - q.t].firstRaid ??= Math.round(this.time)
    q.hp = Math.max(0, q.hp - n)
    if (!q.kind) q.hurt = 5
    if (alive(q)) return
    this.events.push(['burst', q.t, q.x, q.z, q.kind || 'suit'])
    if (q.site && !q.t && !q.build) this.trip[this.points.findIndex((n) => n.id === q.site)] = this.time + 11
    if (q.site) this.events.push(['lost', q.t, q.site])
    if (!q.kind) {
      reconsider(this, q)
      const team = this.teams[q.t]
      q.dead =
        team.hasten &&
        this.buildings.some((b) => b.t === q.t && b.kind === 'gate' && alive(b) && !b.offline && !b.build)
          ? 5
          : 8
      const spent = (upgrades[q.t][q.gear]?.cost || 0) + (q.paid || 0) + (q.morph ? classCost(q, q.form) : 0)
      const recovered = team.reclaim ? Math.min(60 - q.lumen, Math.floor(spent / 2)) : 0
      q.lumen += recovered
      q.lost = Math.ceil(spent - recovered)
      q.paid = 0
      q.morph = q.form = 0
      q.gear = null
      q.deaths++
      q.walk = 0
      if (killer?.name) {
        killer.kills++
        this.totals[killer.t].kills++
      }
      this.events.push(['kill', killer?.name || killer?.kind || 'Rift storm', q.name, q.t, killer?.id, q.id])
    }
  }
  strike(target, n, p, gear = p.gear) {
    this.damage(target, n, p, gear)
    if (!this.teams[p.t].sunder) return
    const other = this.players.find(
      (q) =>
        q !== target &&
        alive(q) &&
        q.t !== p.t &&
        dist(target, q) <= 4 &&
        !blocked(this.map, target, q, 0, 1.3),
    )
    if (!other) return
    this.damage(other, n * 0.25, p, gear)
    this.events.push(['arc', target.id, other.id, p.t])
  }
  fire(p) {
    const kit = role(p)
    if (p.t) p.swingSide = !p.swingSide
    const ambush = p.t === 1 && p.k === 0 && p.ambush > 0 && !p.marked && !p.carrying
    p.ambush = p.stalk = 0
    p.noise = 2.5
    p.cool = kit.delay
    if (kit.mag > 1) p.ammo--
    p.safe = 0
    const x = p.x,
      y = p.y + eyeHeight(this.map, p),
      z = p.z,
      dx = Math.sin(p.yaw) * Math.cos(p.pitch),
      dy = Math.sin(p.pitch),
      dz = -Math.cos(p.yaw) * Math.cos(p.pitch)
    if (kit.mag === 1) {
      const victim = meleeContact(this, p, y)
      if (victim) {
        this.strike(
          victim,
          kit.damage *
            (this.teams[p.t].power ? 1.2 : 1) *
            (victim.kind ? (p.k === 4 ? 1.6 : p.k === 1 ? 0.92 : 0.72) : ambush ? 2 : 1),
          p,
        )
        if (p.k === 0 && !victim.kind) {
          p.hp = Math.min(p.max, p.hp + 7)
          if (ambush && this.teams[1].tracking && alive(victim)) victim.marked = Math.max(victim.marked, 6)
        }
      }
      this.events.push(['slash', p.id, victim?.id || 0, p.k, p.x, p.z, !!(ambush && victim && !victim.kind)])
      return
    }
    if (p.t) return spit(this, p, dx, dy, dz)
    launch(this, p, x, y, z)
  }
  bullet(
    p,
    kit,
    x,
    y,
    z,
    dx,
    dy,
    dz,
    pellet,
    step = Infinity,
    left = kit.reach || 95,
    gear = p.gear,
    rewind = 0,
  ) {
    let len = Math.min(left, deckHit(this.map, x, y, z, dx, dy, dz)),
      cover = false,
      region,
      target
    for (const wall of this.map.walls) len = Math.min(len, hitBox(x, y, z, dx, dy, dz, wall))
    for (const vent of this.map.vents) len = Math.min(len, hitBox(x, y - ductHeight, z, dx, dy, dz, vent))
    for (const door of this.map.doors) len = Math.min(len, hitBox(x, y - 4.8, z, dx, dy, dz, door))
    if (dy < 0) len = Math.min(len, -y / dy)
    if (dy > 0) len = Math.min(len, (13 - y) / dy)
    for (const q of [...this.players, ...this.buildings]) {
      if (!alive(q) || q.safe > 0) continue
      if (q.kind === 'cover') {
        const entry = hitBox(x, y, z, dx, dy, dz, q)
        if (entry < len) {
          region = undefined
          len = entry
          cover = true
          target = q.t === p.t ? undefined : q
        }
        continue
      }
      if (q.t === p.t) continue
      // An evolving Brood is enclosed in a single cocoon for the full
      // growth period. Regular bodies expose separate animated regions.
      if (!q.kind && !q.morph) {
        const contact = playerContact(q, this.time, x, y, z, dx, dy, dz, len, 0, rewind)
        if (contact) {
          region = contact.name
          target = q
          len = contact.at
        }
        continue
      }
      const r = hitRadius(q),
        h = hitHeight(this.map, q)
      const d = !q.kind
        ? bodyEntry(this.map, q, x, y, z, dx, dy, dz)
        : hitBox(x, y - (q.y || 0), z, dx, dy, dz, { x: q.x, z: q.z, w: r * 2, d: r * 2, h })
      if (d < len) {
        region = undefined
        target = q
        len = d
      }
    }
    if (len > step) return false
    const endY = y + dy * len
    const factor = multiplier(region, false)
    if (target)
      this.strike(
        target,
        kit.damage * factor * (this.teams[p.t].power ? 1.2 : 1) * (target.kind ? 0.85 : 1),
        p,
        gear,
      )
    this.events.push([
      'shot',
      p.id,
      p.t,
      rnd(x + dx * len),
      rnd(endY),
      rnd(z + dz * len),
      target?.id || 0,
      factor > 1,
      pellet,
      target ? (target.kind && !target.t ? 'metal' : 'sap') : cover ? 'metal' : len < left ? 'stone' : 'miss',
    ])
    return true
  }
  tickPlayer(p, dt) {
    const auto = p.bot || (p.detached && this.bots) || this.teams[p.t].commander === p.id
    if (p.call && (p.call.until <= this.time || !alive(p) || p.detached)) p.call = null
    if (p.call && !p.call.by && !p.call.offered && p.call.until - this.time <= 7.5) {
      p.call.offered = true
      const helper = this.players
        .filter(
          (q) =>
            q.bot &&
            q.t === p.t &&
            alive(q) &&
            !q.order &&
            !q.carrying &&
            !q.morph &&
            dist(q, p.call) < 36 &&
            !this.players.some((r) => r.call?.by === q.id),
        )
        .sort((a, b) => dist(a, p.call) - dist(b, p.call))[0]
      if (helper) this.signal(helper, { type: 'ack', ...p.call })
    }
    if (p.order?.until <= this.time) {
      p.order = null
      p.path = null
    }
    if (!alive(p)) {
      p.dead -= dt
      if (p.dead <= 0) this.spawn(p)
      return
    }
    if (p.morph) return this.updateGrowth(p, dt)
    if (auto && (p.think -= dt) <= 0) {
      const { yaw, pitch } = p
      think(this, p)
      setIntent(p, yaw, pitch)
      p.think = 0.14 + Math.random() * 0.09
    }
    if (auto) steer(p, dt)
    else p.intent = null
    const input = p.input,
      kit = role(p)
    if (
      !p.t &&
      p.reserve < kit.reserve &&
      this.buildings.some(
        (b) =>
          !b.t &&
          alive(b) &&
          !b.offline &&
          !b.build &&
          ['core', 'well', 'gate'].includes(b.kind) &&
          dist(p, b) < (b.kind === 'well' ? 10 : 6) &&
          !blocked(this.map, p, b, 0, 1.5),
      )
    )
      p.reserve = kit.reserve
    if (p.reload > 0 && p.reload <= dt) {
      const added = Math.min(capacity(p) - p.ammo, p.t ? Infinity : p.reserve)
      p.ammo += added
      if (!p.t) p.reserve -= added
    }
    for (const k of timers) p[k] = Math.max(0, p[k] - dt * (k === 'cd' && p.gear === 'frenzy' ? 2 : 1))
    if (!p.t) p.bloom = Math.max(0, (p.bloom || 0) - dt * 1.24)
    const renew = this.teams[p.t].renew
    if (p.hurt <= (renew ? 2 : 0))
      p.hp = Math.min(p.max, p.hp + dt * ((p.t ? 12 : 7) * (renew ? 2 : 1) + (rooted(this.map, p) ? 6 : 0)))
    if (input.skill && p.cd <= 0) {
      if (p.t && p.k === 0 && p.stalk >= 1 && concealed(this.map, p)) {
        p.ambush = 1.05
        p.stalk = 0
      } else p.noise = 2.5
      const action = p.t ? p.k : p.u
      p.cd = ability(p).cd
      if (!action || (p.t && action === 1)) {
        p.dash = !p.t || action === 1 ? 0.24 : 0.32
        if (p.cling) {
          p.vy = 14 * Math.sin(p.pitch)
          p.cling = 0
        } else if (p.t && p.k === 0 && p.ground) {
          p.vy = 6
          p.ground = false
        }
        const yaw = p.yaw + Math.atan2(input.r || 0, input.f || 0)
        p.dx = Math.sin(yaw)
        p.dz = -Math.cos(yaw)
      }
      if (!p.t && action === 1) p.shield = 3
      if (p.t && action === 2) {
        for (const q of [...this.players, ...this.buildings]) {
          if (
            !q.t ||
            !alive(q) ||
            q.kind === 'core' ||
            q.build ||
            dist(p, q) > 7 ||
            blocked(this.map, p, q, 0, 1.26)
          )
            continue
          q.hp = Math.min(q.max, q.hp + (q.kind ? 94 : 70))
        }
      } else if (action === 2) {
        this.heal(p, p.t, 10, 54)
        this.supply(p, 10, 1)
      }
      if (action === 3) {
        if (p.t) p.flight = 6
        else for (const q of this.players) if (q.t && alive(q) && dist(p, q) < 28) q.marked = 6
      }
      if (action === 4) {
        if (!p.t) this.effects.push({ kind: 'ward', t: p.t, x: p.x, z: p.z, time: 7 })
        else
          for (const q of [...this.players, ...this.buildings]) {
            if (!q.t && alive(q) && dist(p, q) < 7 && !blocked(this.map, p, q, 0, 1.5)) {
              this.damage(q, q.kind ? 210 : 44, p)
              if (!q.kind) q.slow = 3
            }
          }
      }
      this.events.push(['skill', p.id, action, p.x, p.z, p.t])
    }
    input.skill = false
    const oldX = p.x,
      oldZ = p.z
    this.map.contacts = this.players
    move(this.map, p, dt)
    p.speedX = (p.x - oldX) / dt
    p.speedZ = (p.z - oldZ) / dt
    if (!auto) {
      input.jump = false
      input.fire ||= input.tap
      input.tap = false
    }
    if (input.fire && p.ammo && p.cool < 1e-6 && p.reload <= 0) this.fire(p)
    if (!auto) input.fire = input.held ?? input.fire
    if ((p.t || p.reserve > 0) && (input.reload || !p.ammo) && p.ammo < capacity(p) && p.reload <= 0)
      p.reload = kit.reload * (p.gear === 'capacitor' ? 0.65 : 1)
    input.reload = false
  }
  tickStructures(dt) {
    for (const b of this.buildings) {
      if (!alive(b)) continue
      if (b.kind === 'runner' && !b.build) {
        const age = b.offline ? this.time - b.lostAt : 0
        if (age >= 60) {
          b.hp = 0
          continue
        }
        b.h = b.fullHeight * Math.min(1, (60 - age) / 23)
      }
      if (b.acid > 0) {
        b.acid -= dt
        this.damage(b, dt * 84)
      }
      if (!alive(b)) continue
      const working =
        b.kind === 'core' || (!b.build && b.hp >= b.max)
          ? []
          : this.players.filter(
              (p) =>
                alive(p) &&
                p.t === b.t &&
                !p.morph &&
                (p.input.work || p.bot) &&
                dist(p, b) < 4.5 &&
                !blocked(this.map, p, b, 0, 1.5),
            )
      const specialist = working.some((p) => p.t && p.k === 2)
      if (b.build > 0) {
        const built = Math.min(b.build, dt * (specialist ? 3.65 : working.length ? 2.3 : 1))
        b.build -= built
        b.h = constructionHeight(b)
        if (b.build < 1e-7) {
          b.build = 0
          b.h = b.fullHeight
        }
        if (!b.build && b.site) this.events.push(['rig', b.t, b.site])
        b.hp = Math.min(b.max, b.hp + (b.max * 0.45 * built) / buildTime[b.kind])
      } else if (working?.length)
        b.hp = Math.min(b.max, b.hp + dt * (this.teams[b.t].industry ? 68 : 34) * (specialist ? 1.6 : 1))
      if (b.max - b.hp < 1e-6) b.hp = b.max
      if (b.offline || b.build) continue
      if (b.kind === 'well') this.heal(b, b.t, 10, dt * (b.t ? 32 : 21))
      if (b.kind === 'sentry' && (b.cool -= dt) <= 0) {
        b.cool = b.t ? 0.16 : 0.23
        let target,
          min = b.t ? 17 : 23
        for (const p of this.players) {
          if (p.t === b.t || !alive(p) || p.safe > 0) continue
          if (!b.t && concealed(this.map, p)) continue
          const d = dist(b, p)
          if (d < min && !blocked(this.map, b, p, 0, 1.55)) {
            const dy = p.y + eyeHeight(this.map, p) * 0.83 - 1.95
            if (this.map.forts.some((f) => hitBox(b.x, 1.95, b.z, p.x - b.x, dy, p.z - b.z, f) < 1)) continue
            target = p
            min = d
          }
        }
        if (target) {
          b.bearing = Math.atan2(target.x - b.x, target.z - b.z)
          if (b.t) {
            const dx = target.x - b.x,
              dy = target.y + eyeHeight(this.map, target) * 0.83 - 1.95,
              dz = target.z - b.z
            const len = Math.hypot(dx, dy, dz) || 1
            spit(this, b, dx / len, dy / len, dz / len)
            continue
          }
          this.events.push([
            'shot',
            b.id,
            b.t,
            target.x,
            target.y + eyeHeight(this.map, target) * 0.83,
            target.z,
            target.id,
            false,
          ])
          this.damage(target, 10, b)
        }
      }
    }
    this.buildings = this.buildings.filter((b) => alive(b) || b.kind === 'core')
    this.map.forts = this.map.forts.filter(alive)
    this.map.sites = siteBoxes(this.buildings)
    for (const e of this.effects)
      if ((e.time -= dt) <= 0 && e.kind === 'storm') {
        this.events.push(['burst', e.t, e.x, e.z, 'storm'])
        for (const q of [...this.players, ...this.buildings])
          if (q.t !== e.t && dist(e, q) < (e.t ? 10 : 8)) this.damage(q, e.t ? 145 : 200)
      }
    this.effects = this.effects.filter((e) => e.time > 0)
  }
  capture(dt) {
    for (const n of this.points) {
      const near = this.players.filter((p) => alive(p) && !p.morph && dist(p, n) < this.map.rad)
      const weight = near.reduce((s, p) => s + (p.t ? 1 : -1), 0)
      n.contested = near.length > Math.abs(weight)
      const rig = this.buildings.find((b) => b.site === n.id && alive(b))
      n.rig = rig ? (rig.build > 0 ? 'building' : 'online') : null
      if (!weight || rig) continue
      const side = Math.sign(weight),
        t = side > 0 ? 1 : 0
      n.value = clamp(n.value + (side * Math.min(2, 1 + 0.35 * (Math.abs(weight) - 1)) * dt) / 5, -1, 1)
      if (n.owner !== -1 && n.owner !== t && n.value * side >= 0) n.owner = -1
      if (n.value === side && n.owner !== t) {
        n.owner = t
        for (const p of near)
          if (p.t === t) {
            p.caps++
            p.lumen = Math.min(60, p.lumen + 3)
          }
        this.events.push(['cap', t, n.id])
      }
    }
    this.teams.forEach((team, t) => {
      team.rigs = this.points.filter((n) => n.owner === t && n.rig === 'online').length
      team.funds = Math.min(500, team.funds + teamIncome(team.rigs) * dt)
      team.score += team.rigs * dt
      if (team.rigs) this.totals[t].firstRig ??= Math.round(this.time)
      for (const p of this.players)
        if (p.t === t && alive(p)) {
          p.lumen = Math.min(60, p.lumen + personalIncome(team.rigs) * dt)
          if (p.bot && !p.morph && !p.carrying && p.hurt <= 0 && this.time >= p.nextBuy) {
            p.nextBuy = this.time + 1
            const [k, u] = this.preference(p)
            if (!t && !armoryNear(p, this.buildings, this.map)) continue
            if ((k !== p.k || u !== p.u) && p.lumen >= classCost(p, k)) {
              const utility = p.lumen >= classCost(p, k) + utilities[u].price ? u : p.u
              if (!t || !this.players.some((q) => !q.t && alive(q) && dist(q, p) < 17)) {
                this.command(p, { type: 'kit', k, u: utility })
                if (p.morph) continue
              }
            }
            if (p.gear) continue
            const spendable =
              p.lumen - (p.k === k ? 0 : classCost(p, k)) - (p.u === u ? 0 : utilities[u].price)
            const choices = t ? ['venom', 'frenzy', 'leech'] : ['lance', 'jump', 'capacitor']
            const key = choices.find((key) => {
              const item = upgrades[t][key]
              return item.cost <= spendable && (!item.needs || team[item.needs])
            })
            if (!key) continue
            this.buy(p, key)
          }
        }
      if (team.project && (team.project.left -= dt) <= 0) {
        const key = team.project.kind
        team.project = null
        team[key] = true
        if (key === 'breach') this.totals[t].breach = Math.round(this.time)
        if (key === 'armor')
          for (const q of this.players)
            if (q.t === t && alive(q)) {
              q.max += 35
              q.hp += 35
            }
        this.events.push(['tech', t, key])
      }
      team.surge = Math.max(0, team.surge - dt)
      team.storm = Math.max(0, team.storm - dt)
    })
  }
  report(winner, timeout) {
    return {
      round: this.round,
      seconds: Math.round(this.time),
      winner,
      timeout,
      sides: this.teams.map((team, t) => ({
        ...this.totals[t],
        discovered: this.surveys[t].discovered ?? null,
        bay: this.cores[t].name,
        remaining: Math.ceil(this.cores[t].hp),
        rigSeconds: Math.round(team.score),
        deliveries: team.deliveries,
      })),
    }
  }
  tick(dt) {
    this.time += dt
    if (this.end) {
      if (this.time >= this.end.reset) this.reset()
      return
    }
    swing(this.map, this.time)
    if (this.time >= this.nextScout) {
      this.nextScout = this.time + 0.2
      for (const survey of this.surveys) {
        if (!survey.stronghold)
          survey.scout(
            this,
            this.players.filter((q) => q.t === survey.t && alive(q)),
          )
      }
    }
    this.first = 1 - this.first
    for (const t of [this.first, 1 - this.first]) {
      let humans = 0
      for (const p of this.players)
        if (p.t === t) {
          if (!p.bot && !p.detached) humans++
          this.tickPlayer(p, dt)
        }
      this.totals[t].minHumans = Math.min(this.totals[t].minHumans, humans)
    }
    for (const p of this.players)
      if (alive(p)) {
        const pose = updatePose(p, this.time, dt, this.map)
        if (this.networked) rememberPose(p, pose)
      }
    if (this.rounds.length) advanceRounds(this, dt)
    if (this.spores.length) advanceSpores(this, dt)
    for (const q of this.players) if (q.t) q.inBeam = false
    // A scout must point the lantern at a hiding place to expose its occupant.
    for (const scout of this.players) {
      if (scout.t || !scout.vision || !alive(scout) || this.teams[0].commander === scout.id) continue
      const pitch = scout.pitch,
        yaw = scout.yaw
      for (const q of this.players) {
        if (!q.t || !alive(q)) continue
        const dy = q.y + eyeHeight(this.map, q) - scout.y - eyeHeight(this.map, scout)
        const d = Math.hypot(dist(scout, q), dy)
        const forward =
          ((q.x - scout.x) * Math.sin(yaw) - (q.z - scout.z) * Math.cos(yaw)) * Math.cos(pitch) +
          dy * Math.sin(pitch)
        if (d < 15 && forward > 0.944 * d) {
          const hit = (b, offset = 0) =>
            hitBox(
              scout.x,
              scout.y + eyeHeight(this.map, scout) - offset,
              scout.z,
              q.x - scout.x,
              dy,
              q.z - scout.z,
              b,
            ) < 1
          if (
            deckHit(
              this.map,
              scout.x,
              scout.y + eyeHeight(this.map, scout),
              scout.z,
              q.x - scout.x,
              dy,
              q.z - scout.z,
            ) >= 1 &&
            !this.map.solids.some((b) => hit(b)) &&
            !this.map.sites.some((b) => hit(b)) &&
            !this.map.forts.some((b) => hit(b)) &&
            !this.map.vents.some((b) => hit(b, ductHeight))
          ) {
            q.noise = Math.max(q.noise, 0.55)
            q.inBeam = true
          }
        }
      }
    }
    for (const q of this.players) {
      if (!q.t) continue
      // Count time once per target, even if several lanterns overlap.
      q.illuminated = q.inBeam && this.teams[0].tracking ? q.illuminated + dt : 0
      if (q.illuminated >= 0.6 - 1e-6) q.marked = Math.max(q.marked, 3)
      if (q.k !== 0) continue
      if (!alive(q) || q.noise || q.marked || q.carrying || q.morph) q.stalk = q.ambush = 0
      else
        q.stalk =
          !q.cd && concealed(this.map, q) ? Math.min(1, q.stalk + dt * (rooted(this.map, q) ? 5 / 3 : 1)) : 0
    }
    this.tickStructures(dt)
    this.capture(dt)
    for (const b of this.buildings) {
      if (b.t || !['well', 'gate', 'sentry'].includes(b.kind)) continue
      const offline = !connected(this.map, this.points, b.t, b)
      if (offline && !b.offline) this.events.push(['outage', b.t, b.kind])
      b.offline = offline
    }
    extract(this, dt)
    this.infestation.update(this, dt)
    if (this.time >= this.nextAI) {
      this.nextAI = this.time + 6
      for (const t of [0, 1]) automate(this, t)
    }
    if (this.time >= roundTime || this.cores.some((b) => !alive(b))) {
      const lead = this.cores[0].hp - this.cores[1].hp || this.teams[0].score - this.teams[1].score
      const winner = lead === 0 ? -1 : lead > 0 ? 0 : 1
      const timeout = this.time >= roundTime
      const report = this.report(winner, timeout)
      const reports = this.sideSwap && this.round % 2 === 0 ? [...this.previous, report] : [report]
      this.end = { winner, reset: this.time + 15, timeout, reports }
    }
  }
  snapshot() {
    return {
      time: rnd(this.time),
      phase: this.map.phase,
      harvest: Math.floor(this.harvest),
      relic: this.relic,
      round: this.round,
      end: this.end,
      teams: this.teams,
      points: this.points,
      buildings: this.buildings,
      effects: this.effects,
      spores: this.spores.map(({ id, k, x, y, z, vx, vy, vz }) => [
        id,
        k,
        rnd(x),
        rnd(y),
        rnd(z),
        rnd(vx),
        rnd(vy),
        rnd(vz),
      ]),
      events: this.events.splice(0),
      players: this.players.map((p) => [
        p.id,
        p.t,
        p.k,
        rnd(p.x),
        rnd(p.y),
        rnd(p.z),
        rnd(p.yaw),
        rnd(p.pitch),
        Math.ceil(p.hp),
        p.max,
        p.ammo,
        rnd(p.reload),
        rnd(p.cd),
        rnd(p.shield),
        rnd(p.safe),
        rnd(p.dead),
        p.kills,
        p.deaths,
        p.caps,
        p.name,
        p.bot,
        p.order,
        p.form,
        p.seq,
        rnd(p.walk),
        rnd(p.vy),
        p.ground,
        rnd(p.dash),
        p.dx,
        p.dz,
        Math.floor(p.lumen),
        p.gear,
        p.lost,
        p.doubled,
        rnd(p.hurt),
        rnd(p.flight),
        rnd(p.slow),
        rnd(p.marked),
        p.carrying,
        p.deliveries,
        p.paid,
        p.cling,
        0,
        p.reserve,
        p.vision,
        p.u,
        rnd(p.morph),
        Math.floor(p.stalk * 100) / 100,
        rnd(p.ambush),
        rnd(p.vx),
        rnd(p.vz),
        rnd(p.buffer),
        rnd(p.grace),
        rnd(p.crouch),
        !!p.input.aim,
        rnd(p.purge),
        !!p.walking,
        rnd(posePhase(p) ?? 0),
        // Signed remaining time carries both phase and attack side through
        // skipped packets. Empty slots stay empty on the opposing survey.
        p.t && p.cool ? rnd(p.swingSide ? p.cool : -p.cool) : 0,
        p.cling ? rnd(p.grip ?? 0.32) : 0,
      ]),
    }
  }
}
