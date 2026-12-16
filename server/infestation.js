import { flood, shortReach, longReach, energize, failures, levels } from '../public/power.js'
import { cols, rows, charge, cell } from '../public/scouting.js'
import { workNear } from '../public/fieldworks.js'
import { armoryNear, relayRadius } from '../public/world.js'

const size = cols * rows
const speed = 0.62,
  channel = 1.6,
  radius = 5.25
export function canPurge(game, p) {
  return (
    !p.t &&
    p.hp > 0 &&
    p.ground &&
    p.y < 0.1 &&
    !p.carrying &&
    !p.reload &&
    p.hurt < 4.68 &&
    charge(game.map, p) < -0.24 &&
    !workNear(p, game.buildings, game.map) &&
    !armoryNear(p, game.buildings, game.map)
  )
}

// Distances follow passages around corners. Each source advances independently,
// with a short starting bed and a 3 m band of developing tissue. A newly opened
// seal must be colonised even if the source has been alive for minutes.
export class Infestation {
  constructor(map) {
    this.map = map
    this.sources = new Map()
    this.cells = new Uint8Array(size)
    this.fed = new Uint8Array(size)
    this.expiry = new Float32Array(size)
    this.sterile = new Float32Array(size)
    this.parent = Array(size)
    this.next = 0
  }
  pack(memory) {
    const cells = this.cells,
      spans = []
    for (let i = 0; i < size;) {
      if (!cells[i] || (memory && memory[i] !== 2)) {
        i++
        continue
      }
      const start = i
      spans.push(i & 255, i >> 8, 0)
      const offset = spans.length - 1
      while (i < size && cells[i] && (!memory || memory[i] === 2) && i - start < 255) {
        spans.push(cells[i] | (this.fed[i] ? 128 : 0))
        i++
      }
      spans[offset] = i - start
    }
    return Buffer.from(spans).toString('base64')
  }
  purge(game, p) {
    for (const [i, d] of flood(this.map, p, radius)) {
      // The perimeter is the first part that can be recolonised.
      this.sterile[i] = Math.max(this.sterile[i], game.time + 12 + (radius - d) / speed)
    }
    this.next = 0
    game.events.push(['burst', 0, p.x, p.z, 'purge'])
  }

  // Each generation can only attach to the union supplied by earlier ones.
  // Rebuilding from the permanent anchors prevents two severed cysts from
  // keeping one another alive. A second route can take over a broken link.
  grow(n, limit, initial, now) {
    const { map, sources, fed, expiry } = this
    let src = sources.get(n)
    if (!src) {
      src = { distance: initial, last: now }
      sources.set(n, src)
    }
    if (src.phase !== map.phase || !src.path) {
      const old = src.path && new Map(src.path.map(([i, , at]) => [i, at]))
      src.route = new Map()
      src.path = flood(map, n, longReach, src.route)
      src.phase = map.phase
      if (old) {
        let start = Infinity
        for (const [i, d] of src.path) if (!old.has(i)) start = Math.min(start, d)
        for (const node of src.path)
          node[2] = old.has(node[0]) ? old.get(node[0]) : now + (node[1] - start) / speed
      }
    }
    src.distance = Math.min(limit, src.distance + speed * (now - src.last))
    src.last = now
    for (const [i, d, arrival] of src.path) {
      if (d >= src.distance) break
      const scar = this.sterile[i]
      const extent = Math.min(
        src.distance - d,
        arrival == null ? Infinity : (now - arrival) * speed,
        scar ? (now - scar) * speed : Infinity,
      )
      if (extent <= 0) continue
      const f = Math.min(1, extent / 3),
        value = Math.round(127 * f * f * (3 - 2 * f))
      if (value >= fed[i]) {
        const dies = now + 60 - (39 * d) / limit
        expiry[i] = value === fed[i] ? Math.max(expiry[i], dies) : dies
        fed[i] = value
        this.parent[i] = src
      }
    }
  }
  update(game, dt) {
    const { map, cells, sources, fed, expiry } = this
    if (dt)
      for (const p of game.players) {
        if (!p.input.work || p.input.fire || p.input.aim || p.walk > 0.65 || !canPurge(game, p)) {
          p.purge = 0
          continue
        }
        p.purge += dt / channel
        if (p.purge >= 1 - 1e-6) {
          this.purge(game, p)
          p.purge = 0
        }
      }
    const current = levels(game.points, game.teams),
      now = game.time
    const relays = game.buildings.filter((b) => b.t && b.hp > 0 && relayRadius[b.kind])
    const signature = [
      map.phase,
      game.cores[1].hp > 0,
      game.teams[1].industry,
      ...current,
      ...relays.map((b) => (b.build ? -b.id : b.id)),
    ].join('/')
    if (now >= this.next || this.signature !== signature) {
      this.next = now + 0.2
      this.signature = signature
      fed.fill(0)
      this.links = []
      const limit = game.teams[1].industry ? longReach : shortReach
      const reached = new Set()
      for (const n of [game.cores[1], ...game.points]) {
        const hive = n === game.cores[1]
        if (hive ? n.hp <= 0 : n.owner !== 1 || n.rig !== 'online') continue
        reached.add(n)
        this.grow(n, limit, hive ? 13 : 5.7, now)
      }
      let linked = true
      while (linked) {
        linked = false
        for (const b of relays) {
          const slot = cell(map, b)
          if (reached.has(b) || !fed[slot] || charge(map, b, fed) <= 0.24 * 127) continue
          // Record the incoming route before this relay contributes. Trace
          // one real open path even if a second supply could take over.
          const route = this.parent[slot].route
          const chain = [slot]
          for (let i = slot; route.has(i);) {
            i = route.get(i)
            chain.push(i)
          }
          this.links.push(chain.reverse())
          reached.add(b)
          if (b.build) continue
          this.grow(b, relayRadius[b.kind], 1.6, now)
          linked = true
        }
      }
      for (const b of relays) {
        const offline = !reached.has(b)
        if (offline && !b.offline) game.events.push(['outage', 1, b.kind])
        if (b.kind === 'runner') {
          if (offline) b.lostAt ??= now
          else delete b.lostAt
        }
        b.offline = offline
      }
      for (const n of sources.keys()) if (!reached.has(n)) sources.delete(n)
      // Starved cells retract towards the last supplying structure. Keep
      // their drag and shade until the last membrane has actually decayed.
      for (let i = 0; i < size; i++) {
        if (fed[i]) cells[i] = fed[i]
        else if (cells[i])
          cells[i] =
            this.sterile[i] > now
              ? 0
              : Math.min(cells[i], Math.max(0, Math.round(((expiry[i] - now) * 127) / 23)))
      }
      this.encoded = this.pack()
    }
    energize(map, current, failures(game), this.encoded)
  }
}
