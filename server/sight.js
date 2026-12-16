import { hearingRange, stepInterval } from '../public/acoustics.js'
import { raster, deckHit } from '../public/layout.js'
import { visibleLevels, visibleFaults } from '../public/power.js'
import { cols, rows, cell, concealed } from '../public/scouting.js'
import { alive, dist, hitBox, eyeHeight, ductHeight, homes } from '../public/world.js'

const rays = Array.from({ length: 168 }, (_, i) => {
  const a = (i * Math.PI * 2) / 168
  return [Math.cos(a) * 0.64, Math.sin(a) * 0.64]
})
export class Survey {
  constructor(map, t) {
    this.map = map
    this.t = t
    this.memory = new Uint8Array(cols * rows)
    this.terrain = new Uint8Array(cols * rows)
    this.next = 0
    this.checked = new Set()
  }
  // Static bases stay on the chart after discovery, at their last observed
  // health. Bot scouts share this memory even when no client is watching.
  scout(game, allies) {
    const enemy = game.cores[1 - this.t]
    if (game.end || this.sees(allies, enemy)) {
      if (!game.end) this.discovered ??= Math.round(game.time)
      this.stronghold = { ...enemy }
    } else if (!this.stronghold) {
      for (const candidate of homes[enemy.t]) {
        if (
          !this.checked.has(candidate.name) &&
          this.sees(
            allies.filter((q) => dist(q, candidate) < 22),
            { ...candidate, kind: 'core', h: enemy.h },
          )
        )
          this.checked.add(candidate.name)
      }
    }
  }
  refresh(game, allies) {
    const { map, memory, terrain } = this
    if (this.phase !== map.phase) {
      terrain.fill(0)
      for (const b of [...map.walls, ...map.vents]) {
        if (b.h < 1.5) continue
        raster(map, b, cols, rows, (i) => (terrain[i] = b.kind === 'vent' ? 2 : 1))
      }
      this.phase = map.phase
    } else if (game.time < this.next) return
    this.next = game.time + 0.2
    this.lastGrowth = null
    for (let i = 0; i < memory.length; i++) if (memory[i] === 2) memory[i] = 1
    for (const q of allies) {
      const a = q.x / map.s + cols / 2,
        b = q.z / map.s + rows / 2
      const range = q.kind ? (q.kind === 'core' ? 14 : 10) : q.t ? 19 : 16
      const low = q.t && !q.kind && q.k === 0 && q.y >= 3.32
      for (const [dx, dz] of rays) {
        for (let k = 0; k * 0.64 < range; k++) {
          const x = Math.floor(a + dx * k),
            z = Math.floor(b + dz * k)
          if (x < 0 || z < 0 || x >= cols || z >= rows) break
          const i = z * cols + x
          memory[i] = 2
          if (terrain[i] === 1 || (!low && terrain[i] === 2)) break
        }
      }
    }
    const bytes = Buffer.alloc(memory.length / 4)
    for (let i = 0; i < memory.length; i++) bytes[i >> 2] |= memory[i] << ((i & 3) * 2)
    this.encoded = bytes.toString('base64')
  }
  // Continuous sight tests keep the coarse chart grid out of first-person combat.
  // A dark, still creature can be seen by a field player but gets no map marker.
  sees(allies, target) {
    const { map } = this
    const end = (target.y || 0) + (target.kind ? target.h * 0.64 : eyeHeight(map, target) * 0.8)
    for (const q of allies) {
      const d = dist(q, target)
      if (d > (q.kind ? 20 : 48)) continue
      if (d < 3) return true
      const y = (q.y || 0) + (q.kind ? 1.6 : eyeHeight(map, q))
      if (deckHit(map, q.x, y, q.z, target.x - q.x, end - y, target.z - q.z) < 1) continue
      const ray = (box, offset = 0) =>
        hitBox(q.x, y - offset, q.z, target.x - q.x, end - y, target.z - q.z, box)
      if (
        map.walls.some((b) =>
          b.kind === 'wall' || b.kind === 'seal' || b.kind === 'sill' ? ray(b) < 1 : false,
        )
      )
        continue
      if (map.vents.some((b) => ray(b, ductHeight) < 1)) continue
      return true
    }
    return false
  }
  frame(game, frame) {
    const { t, map, memory } = this
    const allies = game.players
      .concat(game.buildings)
      .filter((q) => q.t === t && alive(q) && !q.build && !q.offline && q.kind !== 'cover')
    this.refresh(game, allies)
    if (this.lastGrowth !== map.infestation) {
      this.lastGrowth = map.infestation
      this.infested = t ? map.infestation : game.infestation.pack(memory)
    }
    const contacts = new Set()
    const players = frame.players.map((row, i) => {
      const p = game.players[i]
      if (p.t === t) {
        contacts.add(p.id)
        if (concealed(map, p)) {
          const copy = row.slice()
          copy[42] = 1
          return copy
        }
        return row
      }
      const reveal = p.marked || p.carrying
      if (!reveal && (!alive(p) || !this.sees(allies, p))) {
        // Preserve only the public scoreboard, without position or input.
        const hidden = Array(row.length).fill(null)
        for (const j of [0, 1, 16, 17, 18, 19, 20, 39]) hidden[j] = row[j]
        hidden[8] = 0
        return hidden
      }
      contacts.add(p.id)
      const copy = row.slice()
      for (const j of [21, 23, 30, 32, 40, 47, 48]) copy[j] = null
      if (!reveal && (memory[cell(map, p)] !== 2 || concealed(map, p))) copy[42] = 1
      return copy
    })
    this.scout(game, allies)
    const buildings = game.buildings.filter((b) => b.t === t || (b.kind !== 'core' && this.sees(allies, b)))
    if (this.stronghold) buildings.push(this.stronghold)
    for (const b of buildings) contacts.add(b.id)
    const points = game.points.map((n) => {
      const state = memory[cell(map, n)]
      if (state === 2 || n.owner === t) return n
      return {
        x: n.x,
        z: n.z,
        id: n.id,
        name: state ? n.name : '',
        owner: -1,
        value: 0,
        unknown: !state,
        stale: !!state,
      }
    })
    const events = frame.events.filter(([type, a, b, c]) => {
      if (['skill', 'spit', 'report', 'crowded', 'shot', 'slash', 'splat', 'buy'].includes(type))
        return contacts.has(a)
      if (['tech', 'research', 'order', 'alert', 'rig', 'lost', 'cap', 'outage', 'radio'].includes(type))
        return a === t
      if (type === 'burst') return a === t || memory[cell(map, { x: b, z: c })] === 2
      return true
    })
    const inView = (q) => memory[cell(map, q)] === 2 || allies.some((a) => dist(a, q) < 6)
    const effects = frame.effects.filter((q) => q.t === t || inView(q))
    const spores = t ? frame.spores : frame.spores.filter(([, , x, , z]) => inView({ x, z }))
    return {
      ...frame,
      calls: game.players.filter((q) => q.t === t && q.call && alive(q)).map((q) => q.call),
      players,
      buildings,
      points,
      events,
      effects,
      spores,
      chart: this.encoded,
      infestation: this.infested,
      links: t ? game.infestation.links : undefined,
      light: visibleLevels(map, memory, t),
      faults: visibleFaults(map, memory, t),
      teams: frame.teams.map((team) =>
        team.t === t ? team : { t: team.t, commander: team.commander, deliveries: team.deliveries },
      ),
    }
  }
}

// Sound crossing a blind partition is private to the listener. Send only
// a muffled boot/claw mix, quantised to left, centre or right. No object
// id, position, range or chart contact is added to the team snapshot.
export function muffledSteps(game, listener, packet, beats) {
  const sounds = []
  if (game.end || !listener.hp || game.teams[listener.t].commander === listener.id) return sounds
  for (const [i, q] of game.players.entries()) {
    if (q.t === listener.t || !q.hp || q.safe || q.morph || concealed(game.map, q)) continue
    const distance = Math.hypot(dist(listener, q), q.y - listener.y)
    const reach = hearingRange(q)
    if (!reach || distance > reach * 0.64) continue
    const visible = packet.players[i][8] && !packet.players[i][42]
    const beat = beats.get(q)
    if (beat > game.time && beat - game.time < 0.56) continue
    beats.set(q, game.time + stepInterval(q))
    if (visible) continue
    const side =
      ((q.x - listener.x) * Math.cos(listener.yaw) + (q.z - listener.z) * Math.sin(listener.yaw)) /
      Math.max(1, distance)
    sounds.push([Math.round(side), reach < 9 ? 0 : distance < reach * 0.32 ? 2 : 1])
  }
  return sounds
}
