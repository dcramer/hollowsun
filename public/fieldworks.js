import { inBounds, inBox, alive, dist, clearance, blocked } from './world.js'
export const works = [
  { name: 'Barricade', hp: 340, h: 1.23, cost: 4 },
  { name: 'Bone reef', hp: 275, h: 1.39, cost: 4 },
]
export function footprint(p, yaw = p.yaw) {
  const dx = Math.sin(yaw),
    dz = -Math.cos(yaw),
    turn = Math.abs(dx) > Math.abs(dz)
  const { hp, h } = works[p.t]
  const depth = p.t ? 0.98 : 0.65
  return {
    kind: 'cover',
    x: p.x + dx * 3.5,
    z: p.z + dz * 3.5,
    w: turn ? depth : 2.74,
    d: turn ? 2.74 : depth,
    r: 1.37,
    h,
    max: hp,
    turn,
    t: p.t,
    owner: p.id,
  }
}
export function siteError(map, state, p, f) {
  if (p.morph) return 'Already evolving'
  if (!alive(p) || !p.ground || p.y > 0.04 || p.cling || p.flight) return 'Stand on the floor to build'
  if (p.lumen < works[p.t].cost) return 'Need 4 personal lumen'
  if (!inBounds(map, f, 1.5) || blocked(map, p, f, 0.1, 1)) return 'Out of reach'
  if (
    [...map.walls, ...map.doors, ...map.vents, ...map.bridges].some((b) =>
      b.ux !== undefined
        ? inBox(b, f.x, f.z, f.r + 0.37)
        : Math.abs(b.x - f.x) < (b.w + f.w) * 0.5 + 0.37 && Math.abs(b.z - f.z) < (b.d + f.d) * 0.5 + 0.37,
    )
  )
    return 'Clear the passage'
  if (state.points.some((n) => dist(f, n) < 3.4) || map.bases.some((n) => dist(f, n) < 6))
    return 'Too close to a well or base'
  if (state.buildings.some((b) => alive(b) && inBox(f, b.x, b.z, b.r + 0.56))) return 'Site occupied'
  if (state.players.some((q) => alive(q) && inBox(f, q.x, q.z, clearance(q) + 0.1)))
    return 'Player in the way'
  return ''
}

// Builds start with a solid footing. Its height is shared by the server,
// field renderer and commander so the visible lip is also the shot boundary.
export const buildTime = { cover: 4, runner: 4, tap: 8, sentry: 6, gate: 7, well: 5 }
export const progress = (b) => (b.build ? 1 - b.build / buildTime[b.kind] : 1)
export function constructionHeight(b) {
  const cover = b.kind === 'cover'
  const floor = cover ? 0.48 : 0.19
  return b.fullHeight * (floor + (1 - floor) * progress(b))
}
export function stage(b) {
  if (!b.build) return b.offline ? 'Offline' : 'Online'
  const i = progress(b) < 0.24 ? 0 : progress(b) < 0.73 ? 1 : 2
  return (b.t ? ['Rooting', 'Gestating', 'Hatching'] : ['Footing', 'Framework', 'Fitting'])[i]
}

// Dynamic footprints never enter the static navigation graph. Leave the
// centre aisle of the stone arch clear for a soldier or a small scout.
export function siteBoxes(buildings) {
  const boxes = []
  for (const b of buildings) {
    if (b.kind === 'core' || b.kind === 'cover' || !alive(b)) continue
    const { id, x, z, h } = b
    if (b.kind === 'gate' && !b.t) {
      for (const side of [-1, 1]) boxes.push({ id, x, z: z + side * 1.1, h, w: 1.17, d: 1 })
    } else {
      const width = b.r * (b.kind === 'gate' ? 1.57 : 1.58)
      boxes.push({ id, x, z, h, w: width, d: width })
    }
  }
  return boxes
}

export function workNear(p, buildings, map) {
  return buildings.find(
    (b) =>
      b.t === p.t &&
      b.kind !== 'core' &&
      (b.build > 0 || b.hp < b.max) &&
      dist(p, b) < 4.5 &&
      !blocked(map, p, b, 0, 1.5),
  )
}
