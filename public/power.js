import { raster } from './layout.js'
// Solve the travel distance to each well once per gate configuration. Light
// follows the galleries, with no diagonal shortcuts through stone or low ducts.
import { cols, rows, cell } from './scouting.js'
const cache = new WeakMap()
export const shortReach = 13,
  longReach = 25
const offsets = [1, -1, cols, -cols, cols + 1, cols - 1, -cols + 1, -cols - 1]
function topology(map) {
  const previous = cache.get(map)
  if (previous?.phase === map.phase) return previous
  const size = cols * rows,
    solid = new Uint8Array(size)
  for (const b of map.walls.concat(map.vents)) {
    if (b.h < 1.5 && b.kind !== 'vent') continue
    raster(map, b, cols, rows, (i) => (solid[i] = 1))
  }
  const state = { phase: map.phase, solid }
  cache.set(map, state)
  return state
}
function routes(map) {
  const state = topology(map)
  return (state.fields ??= map.points.map((n) => flood(map, n)))
}
export function flood(map, n, radius = longReach, parents) {
  const { solid } = topology(map),
    size = solid.length
  const limit = Math.floor((radius * 10) / map.s),
    buckets = Array.from({ length: limit + 1 }, () => [])
  const costs = new Uint16Array(size).fill(65535),
    source = cell(map, n),
    out = []
  if (source < 0 || solid[source]) return out
  buckets[0].push(source)
  costs[source] = 0
  for (let d = 0; d <= limit; d++)
    for (const i of buckets[d]) {
      if (d !== costs[i]) continue
      out.push([i, (d * map.s) / 10])
      for (let k = 0; k < 8; k++) {
        const j = i + offsets[k],
          diagonal = k >= 4
        if (j < 0 || j >= size || solid[j] || Math.abs((i % cols) - (j % cols)) > 1) continue
        if (diagonal && (solid[i + ((j % cols) - (i % cols))] || solid[i + Math.sign(j - i) * cols])) continue
        const next = d + (diagonal ? 14 : 10)
        if (next > limit || next >= costs[j]) continue
        if (parents) parents.set(j, i)
        costs[j] = next
        buckets[next].push(j)
      }
    }
  return out
}
export function levels(points, teams) {
  return points.map((n) =>
    n.rig !== 'online' ? 0 : (n.owner === 0 ? 1 : -1) * (teams[n.owner].industry ? 2 : 1),
  )
}
const reach = (level) => (Math.abs(level) > 1 ? longReach : shortReach)
// A hidden installation can light a visible corridor. Report only sources
// that affect current sight and never send its HP, expenses or build timer.
export function visibleLevels(map, memory, team) {
  return map.current.map((v, k) =>
    v < 0 && !team && map.infestation != null
      ? memory[cell(map, map.points[k])] === 2
        ? v
        : 0
      : !v || v * (team ? -1 : 1) > 0 || routes(map)[k].some(([i, d]) => d < reach(v) && memory[i] === 2)
        ? v
        : 0,
  )
}
// A loss of power is a separate field. It cannot grant a Root's healing
// bonus. Share only the fault strength visible on the team's scouting grid.
export function visibleFaults(map, memory, t) {
  return map.faults.map((v, k) =>
    !t || !v || routes(map)[k].some(([i, d]) => d < shortReach && memory[i] === 2) ? v : 0,
  )
}
export function failures(game) {
  return game.points.map((n, i) => {
    if (n.rig === 'online') {
      game.trip[i] = 0
      if (n.owner !== 0) return 0
      const drill = game.buildings.find((b) => b.site === n.id && b.hp > 0)
      // The generator falters under half integrity, more often below 20%.
      if (!drill || drill.hp >= drill.max * 0.5) return 0
      const step = (Math.floor(game.time * 6) + i * 7) % 19
      return step === 2 || step === 4 || (drill.hp < drill.max * 0.2 && step >= 13) ? 1 : 0
    }
    const left = game.trip[i] - game.time
    if (left <= 0) return 0
    return left >= 3 ? 1 : Math.ceil(left * 4) / 12
  })
}
export function energize(map, current, faults = current.map(() => 0), infestation) {
  const signature =
    map.phase + '/' + current.join(',') + '/' + faults.join(',') + '/' + (infestation ?? 'preview')
  if (signature === map.signature) return false
  map.signature = signature
  map.infestation = infestation
  map.current = current
  map.faults = faults
  const loss = (map.outage = new Float32Array(cols * rows))
  const voltage = (map.voltage = new Float32Array(cols * rows))
  for (let k = 0; k < current.length; k++) {
    const level = current[k]
    if (faults[k])
      for (const [i, d] of routes(map)[k]) {
        if (d >= shortReach) break
        loss[i] = Math.max(loss[i], faults[k] * Math.min(1, (shortReach - d) * 0.24))
      }
    if (!level || (level < 0 && infestation != null)) continue
    const r = reach(level)
    for (const [i, d] of routes(map)[k]) {
      if (d >= r) break
      const fade = Math.min(1, (r - d) / (0.63 * r))
      voltage[i] += (level > 0 ? 1 - faults[k] : -1) * fade * fade * (3 - 2 * fade)
    }
  }
  // Row spans carry only occupied cells. Drill illumination cancels live tissue.
  map.sap = infestation == null ? null : new Float32Array(cols * rows)
  if (infestation) {
    const spans = atob(infestation)
    for (let j = 0; j < spans.length;) {
      const start = spans.charCodeAt(j++) + 256 * spans.charCodeAt(j++),
        count = spans.charCodeAt(j++)
      for (let i = start; i < start + count; i++) {
        const v = spans.charCodeAt(j++),
          strength = (v & 127) / 127
        voltage[i] -= strength
        if (v & 128) map.sap[i] = strength
      }
    }
  }
  for (let i = 0; i < voltage.length; i++) voltage[i] = Math.max(-1, Math.min(1, voltage[i]))
  return true
}
