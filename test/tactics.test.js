import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../server/game.js'
import { think, objective } from '../server/ai.js'
import { flank, setIntent, steer, shelter } from '../server/tactics.js'
import { opening, assess, nextProject } from '../server/strategy.js'

function passage() {
  const game = new Game(5, false, () => 0)
  const marine = game.add(0),
    hunter = game.add(1)
  for (const q of game.players)
    Object.assign(q, { x: q.t ? 8 : 0, y: 0, z: 0, safe: 0, yaw: q.t ? -Math.PI / 2 : Math.PI / 2 })
  const walls = []
  Object.assign(game.map, {
    walls,
    human: walls,
    crawls: walls,
    solids: walls,
    sites: [],
    forts: [],
    vents: [],
    shade: [],
  })
  game.pilotSight = { walls }
  game.buildings = game.cores
  return { game, marine, hunter, walls }
}
test('An AI turn preserves travel and waits for its target before firing or dashing', () => {
  const { marine: p } = passage()
  p.input = { f: 1, r: 0, fire: true, skill: true }
  p.yaw = Math.PI
  setIntent(p, 0, 0)
  let uses = 0
  for (let i = 0; i < 15; i++) {
    const before = p.yaw
    steer(p, 1 / 30)
    assert(Math.abs(before - p.yaw) < 0.301)
    const { f, r, skill, fire } = p.input
    assert(Math.abs(f * Math.cos(p.yaw) - r * Math.sin(p.yaw) + 1) < 1e-6)
    if (i < 9) assert(!fire && !skill)
    if (skill) uses++
    p.input.skill = false
  }
  assert(p.input.fire)
  assert.equal(uses, 1)
  p.yaw = -Math.PI + 0.05
  setIntent(p, Math.PI - 0.05, 0)
  steer(p, 1 / 30)
  assert(p.yaw > Math.PI)
})
test('A patrol watches the last visible position without following the target behind the wall', () => {
  const { game, marine, hunter, walls } = passage()
  think(game, marine)
  assert.equal(marine.focus, hunter.id)
  const at = marine.sighting
  walls.push({ x: 3, z: 0, w: 0.5, d: 10, h: 5 })
  hunter.z = 4
  game.time += 0.5
  think(game, marine)
  assert.equal(marine.focus, undefined)
  assert.equal(marine.sighting, at)
  assert.equal(marine.sighting.z, 0)
  assert.equal(marine.yaw, Math.PI / 2)
  assert(!marine.input.fire)
  game.time += 1
  think(game, marine)
  assert.notEqual(marine.yaw, Math.PI / 2)
})
test('A wounded bot breaks sight to reload, unless already sent on an order', () => {
  const { game, marine, hunter, walls } = passage()
  walls.push({ x: 2, z: 2, w: 0.6, d: 1.4, h: 4 })
  const refuge = shelter(game, marine, hunter)
  assert(refuge.covered && refuge.z > 0)
  Object.assign(marine, { ammo: 4, hp: 24, hurt: 3 })
  think(game, marine)
  assert(!marine.input.reload && marine.input.r > 0 && marine.fallback.covered)
  const { x, z } = marine.fallback
  Object.assign(marine, { x, z })
  think(game, marine)
  assert(!marine.focus && marine.input.reload)
  marine.order = { x: 5, z: 0, until: 10 }
  think(game, marine)
  assert.equal(marine.fallback, null)
  game.spawn(marine)
  assert(!marine.sighting && !marine.intent)
})
test('Squadmates split around a shared target, hold their lanes and respect a blocked side', () => {
  const { game, marine, hunter, walls } = passage()
  const ally = game.add(0)
  Object.assign(ally, { x: 0, y: 0, z: 0, focus: hunter.id })
  marine.focus = hunter.id
  const side = flank(game, marine, hunter)
  assert(Math.abs(side) === 1)
  assert.equal(flank(game, ally, hunter), -side)
  assert.equal(flank(game, marine, hunter), side)
  walls.push({ x: 0, z: 1.6 * side, w: 4, d: 0.25, h: 4 })
  game.time = 1
  assert.equal(flank(game, marine, hunter), -side)
})
test('A hidden pack waits for a teammate to commit before closing on a distant target', () => {
  const { game, marine, hunter } = passage()
  game.map.shade = [[11, 0, 9]]
  Object.assign(hunter, { x: 11, stalk: 1 })
  think(game, hunter)
  assert(hunter.input.crouch && !hunter.input.f)
  const mate = game.add(1)
  Object.assign(mate, { x: 4, z: 0, focus: marine.id })
  think(game, hunter)
  assert(hunter.input.f > 0)
})
test('Observed specialized equipment affects research temporarily. Hidden opposition cannot alter it', () => {
  const { game, hunter, walls } = passage()
  const plan = (game.plans[0] = opening(game, 0, 0))
  hunter.k = 3
  walls.push({ kind: 'wall', x: 4, z: 0, w: 0.3, h: 5, d: 6 })
  assess(game, 0)
  assert.equal(nextProject(game, 0), 'armor')
  walls.length = 0
  assess(game, 0)
  assert.equal(nextProject(game, 0), 'power')
  game.time = 91
  assert.equal(nextProject(game, 0), 'armor')
  assert.equal(plan.tech[0], 'armor')
})

test('A scout that dies on a raid changes its crossing and clears that plan after arrival', () => {
  const game = new Game(5, true, () => 2)
  const p = game.players.find((q) => !q.t && q.slot === 2)
  game.time = 105
  game.teams[0].rigs = 2
  p.safe = 0
  p.goal = objective(game, p).id
  assert.equal(p.goal, 'Med Lab')
  p.z = game.points[2].z
  game.damage(p, 1000)
  game.spawn(p)
  game.teams[0].rigs = 1
  assert.equal(objective(game, p), game.points[game.plans[0].focus])
  game.teams[0].rigs = 2
  const waypoint = objective(game, p)
  assert.match(waypoint.id, /^flank[AB]$/)
  Object.assign(p, { x: waypoint.x, z: waypoint.z })
  assert.equal(objective(game, p).id, 'Med Lab')
  assert(!p.detour)
})
