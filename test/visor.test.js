import assert from 'node:assert/strict'
import test from 'node:test'
import { playerContact, updatePose } from '../server/hitboxes.js'
import { Game } from '../server/game.js'
import { advanceSpores } from '../server/spores.js'
import { bileSeconds, eyeHeight, kits } from '../public/world.js'

function setup() {
  const game = new Game(5, false, () => 0)
  const q = game.add(0, 'Visor'),
    p = game.add(1, 'Spitter')
  Object.assign(q, { x: 6, y: 0, z: 0, yaw: -Math.PI / 2, pitch: 0, safe: 0 })
  Object.assign(p, { x: -5, y: 0, z: 0, yaw: Math.PI / 2, pitch: 0, k: 2, ammo: 8 })
  function hit(height = eyeHeight(game.map, q), offset = 0) {
    p.z = q.z + offset
    const from = eyeHeight(game.map, p) - 0.12
    const flight = 11 / 29
    p.pitch = Math.atan((height - from - (p.k === 2 ? 1.89 * flight - 3.1 * flight ** 2 : 0)) / 11)
    game.fire(p)
    for (let n = 0; n < 36; n++) advanceSpores(game, 1 / 30)
    assert.equal(game.spores.length, 0)
  }
  return { game, q, p, hit }
}
test('Bile on the front glass respects stance, direction and the position of the hit', () => {
  for (const crouch of [0, 0.5, 1]) {
    const { game, q, hit } = setup()
    q.crouch = crouch
    hit(eyeHeight(game.map, q) + 0.1, -0.2)
    assert.equal(q.hp, q.max - 31.25)
    assert.equal(q.visor.length, 4)
    assert(q.visor[1] > 0.4, JSON.stringify(q.visor))
    assert(!JSON.stringify(game.snapshot()).includes('visor'))
  }
})
test('Body, shoulder, rear, Luna, protected and intercepted hits leave the glass clear', () => {
  for (const scenario of ['body', 'shoulder', 'back', 'side', 'luna', 'safe', 'wall', 'fatal']) {
    const { game, q, p, hit } = setup()
    if (scenario === 'back') q.yaw = Math.PI / 2
    if (scenario === 'side') q.yaw = 0
    if (scenario === 'luna') p.k = 3
    if (scenario === 'safe') q.safe = 1
    if (scenario === 'fatal') q.hp = 10
    if (scenario === 'wall') game.map.walls.push({ x: 0, z: 0, w: 0.14, h: 3, d: 4 })
    hit(scenario === 'body' ? 0.88 : eyeHeight(game.map, q), scenario === 'shoulder' ? 0.49 : 0)
    assert.equal(q.hp < q.max, !['wall', 'safe'].includes(scenario), scenario)
    assert.equal(q.visor, null, scenario)
  }
})
test('A salvo cannot keep refreshing the stain and a fresh suit starts clean', () => {
  const { game, q, hit } = setup()
  q.max = q.hp = 160
  hit()
  const first = q.visor
  assert(first)
  game.time = bileSeconds + 0.3
  hit()
  assert.equal(q.visor, first)
  game.time = bileSeconds + 0.81
  hit()
  assert.notEqual(q.visor, first)
  game.spawn(q)
  assert.equal(q.visor, null)
})
test('An unupgraded Spitter needs five body hits or four visor hits against a fresh Vanguard', () => {
  for (const [height, count] of [
    [0.9, 5],
    [1.65, 4],
  ]) {
    const { game, q, hit } = setup()
    for (let i = 1; i <= count; i++) {
      game.time = i * 0.3
      hit(height)
      assert.equal(q.hp > 0, i < count)
    }
  }
})

test('Every Brood skull has a front hit volume with the back shielded by the body', () => {
  for (const [k, y] of [0.44, 1.25, 0.67, 0.82, 2.35].entries()) {
    const q = { x: 0, y: 0, z: 0, id: 1, yaw: 0, pitch: 0, ground: true, walk: 0, crouch: 0, k, t: 1 }
    assert.equal(playerContact(q, 10, 0, y, -6, 0, 0, 1, 12)?.name, 'head', 'face ' + k)
    assert.equal(playerContact(q, 10, 0, y, 6, 0, 0, -1, 12)?.name, 'body', 'back ' + k)
    assert.equal(playerContact(q, 10, 0, y, -6, 0, 0, 1, 1), undefined, 'out of reach')
    q.yaw = Math.PI
    assert.equal(playerContact(q, 11, 0, y, -6, 0, 0, 1, 12)?.name, 'body', 'turned ' + k)
  }
})

test('Spitter sacs and the Behemoth jaw take bonus damage. The raised shell does not', () => {
  const { game, q, p } = setup()
  Object.assign(p, { x: 0, z: 0, yaw: 0, pitch: 0, safe: 0 })
  for (const [k, y, z, zone] of [
    [2, 1.31, 0.57, 'sac'],
    [2, 0.659, -0.645, 'head'],
    [4, 1.53, -1.59, 'jaw'],
    [4, 2.81, 0.52, 'body'],
  ]) {
    p.k = k
    p.hp = p.max = 400
    game.time++
    assert.equal(playerContact(p, game.time, 5, y, z, -1, 0, 0, 10)?.name, zone)
    game.bullet(q, kits[0], 5, y, z, -1, 0, 0, 0)
    assert.equal(p.max - p.hp, zone === 'body' ? 27 : 40.5)
    assert.equal(game.events.at(-1)[7], zone !== 'body')
  }
})

test('Head volumes follow the climbing Skitter, the running cycle and the lowered helmet', () => {
  const q = {
    x: 0,
    y: 2,
    z: 0,
    id: 1,
    yaw: 0,
    pitch: 0,
    ground: false,
    walk: 0,
    crouch: 0,
    k: 0,
    t: 1,
    cling: 2,
  }
  assert.equal(playerContact(q, 1, 0, 2.22, 1, 0, 0, -1, 2)?.name, 'head')
  const marine = { ...q, t: 0, ground: true, cling: 0, y: 0, walk: 5 }
  const track = (t) => updatePose(marine, t, 1 / 30).parts.head.matrixWorld.elements.slice(12, 15)
  const initial = track(1)
  assert.notDeepEqual(initial, track(1.034))
  marine.walk = 0
  marine.crouch = 1
  for (let j = 0; j < 15; j++) track(2 + j / 30)
  assert.equal(playerContact(marine, 3, 0, 1.7, -3, 0, 0, 1, 6), undefined)
  assert.equal(playerContact(marine, 3, 0, 1.04, -3, 0, 0, 1, 6)?.name, 'visor')
})
