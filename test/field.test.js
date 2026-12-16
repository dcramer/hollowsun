import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { swing } from '../public/pendulums.js'
import { rooted, charge, concealed, darkness, cell, cols, rows } from '../public/scouting.js'
import { energize, levels, visibleLevels } from '../public/power.js'
import { arena, brood, body, clearance, kits, move, utilities, hitHeight, role } from '../public/world.js'
import { works } from '../public/fieldworks.js'
import meshes from '../public/art/orbitalBodies.js'
import gauntlets from '../public/art/gauntlets.js'
import outfits from '../public/art/meshes.js'

function run(g, frames) {
  for (let i = 0; i < frames; i++) g.tick(1 / 30)
}
test('Registered skin has separate surface coordinates and coverage for the reverse views', () => {
  for (const [k, [, count, encoded, projection]] of meshes.entries()) {
    const data = Buffer.from(encoded, 'base64'),
      uv = Buffer.from(projection, 'base64')
    const dorsal = k !== 3 && k !== 5
    const stride = dorsal ? 10 : 4
    assert.equal(uv.length, count * stride)
    let visible = 0,
      reverse = 0
    for (let i = 0; i < count; i++) {
      const front = (data[i * 22 + 9] & 15) >= 4
      const back = dorsal && uv.readUInt16LE(i * stride + 8) > 14000
      if (front || back) visible++
      if (front) assert(uv.readUInt32LE(i * stride) > 0)
      if (back) {
        reverse++
        assert(uv.readUInt32LE(i * stride + 4) > 0)
      }
    }
    assert(visible > count * 0.6)
    if (dorsal) assert(reverse > count * 0.18)
  }
})
test('Joints use blended skin with continuous weights across the surface', () => {
  for (const [k, [rig, n, stream]] of meshes.entries()) {
    const data = Buffer.from(stream, 'base64')
    const bound = new Set()
    let blended = 0,
      normals = 0
    for (let i = 0; i < n; i++) {
      const b = i * 22
      bound.add(data[b + 14])
      if (data[b + 19]) blended++
      const x = data.readUInt16LE(b + 10) & 4095,
        y = data.readUInt16LE(b + 12)
      assert(y <= 4095)
      if (x || y) normals++
      if (k === 3 && data.readInt16LE(b + 2) < 0) assert(rig[data[b + 14]][0].startsWith('train'))
    }
    assert(normals > 0.99 * n)
    assert(blended > n * 0.025)
    if (k === 0) for (const [j, [part]] of rig.entries()) assert(bound.has(j), 'Missing Skitter ' + part)
    for (let j = n * 22; j < data.length; j += 6) {
      for (let edge = 0; edge < 3; edge++) {
        const a = data.readUInt16LE(j + 2 * edge) * 22,
          b = data.readUInt16LE(j + 2 * ((edge + 1) % 3)) * 22
        assert.equal(data[a + 11] >>> 4, data[b + 11] >>> 4)
        if (data[a + 18] === 255 && data[b + 18] === 255) assert.equal(data[a + 14], data[b + 14])
      }
    }
  }
})
test('Both glove and sleeve preserve the Blender normals and only the sleeve carries the gauge', () => {
  assert.equal(gauntlets.length, 4)
  const bounds = []
  for (const [k, [count, encoded]] of gauntlets.entries()) {
    const bytes = Buffer.from(encoded, 'base64')
    assert.equal((bytes.length - count * 14) % 6, 0)
    let screen = 0
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < count * 14; i += 14) {
      const length = Math.hypot(bytes.readInt8(i + 10), bytes.readInt8(i + 11), bytes.readInt8(i + 12))
      assert(Math.abs(length - 127) < 1)
      if (bytes[i + 9] === 5) screen++
      for (let j = 0; j < 3; j++) {
        const x = bytes.readInt16LE(i + j * 2) / 60
        lo[j] = Math.min(x, lo[j])
        hi[j] = Math.max(x, hi[j])
      }
    }
    assert.equal(screen > 0, k % 2 === 1)
    bounds.push([...lo, ...hi])
    if (k >= 2) {
      assert(count < gauntlets[k - 2][0] / 3)
      assert(
        bounds[k].every((x, j) => Math.abs(x - bounds[k - 2][j]) < 2),
        'Preserve forearm and glove bounds to 2 mm',
      )
    }
    for (let i = count * 14; i < bytes.length; i += 2) assert(bytes.readUInt16LE(i) < count)
  }
})
test('Exported models share one metric scale and ground plane, including the tall tusks and tail', () => {
  assert.equal(meshes.length, 6)
  for (const [k, [skeleton, n, stream]] of meshes.entries()) {
    const data = Buffer.from(stream, 'base64')
    const heights = [],
      used = new Set()
    let lo = Infinity,
      hi = -Infinity,
      dark = 0
    for (const [j, [name, parent, ...v]] of skeleton.entries()) {
      assert.equal(v.length, 3)
      assert(v.every(Number.isFinite))
      assert(parent < j && parent >= (j === 0 ? -1 : 0), name)
    }
    const triangles = (data.length - n * 22) / 6
    assert(triangles >= 18000 && triangles <= 100000, 'mesh detail and 5v5 triangle budget')
    assert.equal((data.length - n * 22) % 6, 0)
    for (let i = 0; i < n; i++) {
      const b = i * 22
      heights.push(data.readInt16LE(b + 2) / 7000)
      if (data[b + 9] >> 4) dark++
      let weight = 0
      for (let j = 0; j < 4; j++) {
        assert(data[b + 14 + j] < skeleton.length + (k === 5 ? 2 : 0))
        weight += data[b + 18 + j]
      }
      assert(Math.abs(weight - 255) <= 2)
    }
    assert(dark > n * 0.1)
    for (let i = n * 22; i < data.length; i += 2) {
      const index = data.readUInt16LE(i)
      assert(index < n)
      used.add(index)
      lo = Math.min(lo, heights[index])
      hi = Math.max(hi, heights[index])
    }
    assert(used.size > n * 0.83)
    const name = brood[k]?.name ?? 'Vanguard'
    assert(Math.abs(lo - (k === 3 ? -0.492 : 0)) < 0.02, name + ' ground or wing train')
    assert(Math.abs(hi - lo - (body[k]?.height ?? 1.94)) < 0.026, name + ' silhouette')
    if (k === 5) continue
    assert(body[k].eye < hitHeight(arena(), { t: 1, k, x: 0, z: 0 }))
    assert(clearance({ t: 1, k }) <= body[k].hit)
  }
  assert(kits.every((k) => k.hp === 125 && k.speed === kits[0].speed))
})
test('Blender fittings have complete triangles and attach to existing joints', () => {
  const attachments = ['0body', '0head', '1body', '1head', '2head', '3palpl', '3palpr', '4body', '4head']
  for (const key of attachments) {
    const [skeleton] = meshes[Number(key[0])]
    assert(
      skeleton.some(([name]) => name === key.slice(1)),
      key,
    )
  }
  const expected = [
    ...attachments,
    ...utilities.map((_, k) => 'module' + k),
    'capacitor',
    'jump',
    'lance',
    'pressureSeal',
  ]
  assert.deepEqual(Object.keys(outfits).sort(), expected.sort())
  for (const [key, [count, encoded]] of Object.entries(outfits)) {
    const bytes = Buffer.from(encoded, 'base64')
    const start = count * 8
    assert(count > 0 && start < bytes.length, key)
    if (key.startsWith('module')) {
      // Hardware stays aft of the arm swing, even during a refit.
      for (let i = 0; i < start; i += 8) assert(bytes.readInt16LE(i + 4) > 1800, key)
    }
    assert.equal((bytes.length - start) % 6, 0, key)
    for (let i = start; i < bytes.length; i += 2) assert(bytes.readUInt16LE(i) < count, key)
  }
})
test('A moving lantern sweeps an otherwise concealed pocket in sync on each client', () => {
  const a = arena(),
    b = arena(),
    q = { x: 0, z: -12, t: 1, k: 0, y: 0, walk: 0 }
  swing(a, 0)
  assert(concealed(a, q))
  swing(a, 1.5)
  swing(b, 1.5)
  assert.deepEqual(a.lamps, b.lamps)
  assert(!concealed(a, q))
  swing(a, 2.5)
  assert(concealed(a, q))
  for (const flag of ['marked', 'carrying', 'noise', 'walk']) assert(!concealed(a, { ...q, [flag]: 1 }))
})
test('Working rigs transform cover, industry changes range and unseen enemies disclose no production', () => {
  const m = arena(),
    n = m.points[1],
    p = { x: 0, z: -11 }
  const teams = [{}, {}]
  n.owner = 0
  n.rig = 'building'
  const update = () => energize(m, levels(m.points, teams))
  update()
  assert.equal(darkness(m, p), 1)
  n.rig = 'online'
  update()
  assert(darkness(m, p) > 0.68)
  teams[0].industry = true
  update()
  assert(darkness(m, p) < 0.68)
  n.owner = 1
  update()
  assert(darkness(m, n) > 0.9)
  const memory = new Uint8Array(rows * cols)
  assert.deepEqual(visibleLevels(m, memory, 0), [0, 0, 0, 0, 0])
  memory[cell(m, n)] = 2
  assert.deepEqual(visibleLevels(m, memory, 0), [0, -1, 0, 0, 0])
  n.rig = null
  update()
  assert.equal(darkness(m, n), 0)
  m.walls.push({ x: 3, z: 0, h: 8, w: 2, d: 40 })
  m.phase++
  n.rig = 'online'
  n.owner = 0
  update()
  assert.equal(charge(m, { x: 6, z: 0 }), 0)
  assert(charge(m, { x: -3, z: 0 }) > 0.8)
})
test('A Root hastens recovery and ambushes only on living ground. Destroying it cuts the effect', () => {
  const g = new Game(5, false),
    q = g.add(1, 'Stalker'),
    n = g.points[1]
  Object.assign(n, { owner: 1, value: 1 })
  assert.equal(g.action(1, 'tap', n), undefined)
  const rig = g.buildings.find((b) => b.site === n.id)
  rig.build = 0
  rig.hp = rig.max
  Object.assign(q, { x: -3, z: 0, hp: 41, hurt: 0, safe: 0, ground: true, y: 0 })
  run(g, 1)
  assert(rooted(g.map, q))
  assert(!rooted(g.map, { ...q, ground: false, y: 1 }))
  assert(!rooted(g.map, { ...q, t: 0 }))
  const hp = q.hp
  run(g, 19)
  assert.equal(q.stalk, 1)
  assert(Math.abs(q.hp - hp - (19 / 30) * 18) < 0.001)
  g.damage(q, 5)
  const injured = q.hp
  run(g, 12)
  assert.equal(q.hp, injured)
  g.damage(rig, rig.max * 2)
  run(g, 2)
  assert(!rooted(g.map, q))
  // The existing ambush survives while the starving mat still casts shade.
  assert.equal(q.stalk, 1)
  q.stalk = 0
  run(g, 15)
  assert(Math.abs(q.stalk - 0.5) < 0.001)
  q.hurt = 0
  run(g, 15)
  assert(Math.abs(q.hp - injured - 6) < 0.001)
})
function stalk() {
  const g = new Game(5, false),
    q = g.add(1, 'Watcher'),
    s = g.add(0, 'Guard')
  Object.assign(q, { x: 65, z: -12.5, safe: 0, yaw: Math.PI })
  Object.assign(s, { x: 65, z: -7, safe: 0, yaw: 0 })
  run(g, 35)
  assert.equal(q.stalk, 1)
  return { g, q, s }
}
test('Skitter ambush consumes the opening hit and never repeats on the second strike', () => {
  const { g, q, s } = stalk()
  q.input.skill = true
  run(g, 5)
  assert(q.ambush > 0 && concealed(g.map, q))
  s.hp = s.max = 160 // Plating survives the two strikes
  const hp = s.hp
  g.fire(q)
  const opener = hp - s.hp
  assert.equal(opener, 2 * brood[0].damage)
  assert(!q.ambush && !concealed(g.map, q))
  g.fire(q)
  assert(Math.abs(hp - s.hp - opener * 1.5) < 0.01)
})
test('Directed light and scanning deny the ambush. A lantern pointed away leaves it intact', () => {
  const { g, q, s } = stalk()
  s.vision = true
  s.yaw = Math.PI
  run(g, 1)
  assert.equal(q.stalk, 1)
  s.yaw = 0
  run(g, 1)
  assert(q.noise > 0 && !q.stalk && !concealed(g.map, q))
  q.input.skill = true
  run(g, 1)
  assert.equal(q.ambush, 0)
  const other = stalk()
  other.q.marked = 6
  other.q.input.skill = true
  run(other.g, 1)
  assert.equal(other.q.ambush, 0)
})
test('Cover spends personal lumen, stops movement and shots, accepts allied repairs, and has a two-piece limit', () => {
  for (const t of [0, 1]) {
    const g = new Game(5, false),
      p = g.add(t, 'Mason')
    Object.assign(p, { x: -62, z: 0, yaw: Math.PI / 2, lumen: 12 })
    const funds = g.teams[t].funds
    const build = (yaw) => g.command(p, { type: 'fortify', yaw })
    assert.equal(build(Math.PI / 2), undefined)
    const cover = g.map.forts[0]
    assert.equal(p.lumen, 12 - works[t].cost)
    assert.equal(g.teams[t].funds, funds)
    assert(build(Math.PI / 2))
    assert.equal(p.lumen, 8)
    const helper = g.add(t, 'Helper')
    helper.lumen = 12
    if (t) {
      assert.equal(g.command(helper, { type: 'kit', k: 2 }), undefined)
      for (let i = 0; i < 75; i++) g.tickPlayer(helper, 1 / 30)
    }
    Object.assign(helper, { x: -61, z: 1, safe: 0, input: { work: true } })
    g.tickStructures(1.2)
    assert.equal(!cover.build, t === 1)
    g.tickStructures(3)
    const old = cover.hp
    g.damage(cover, 100)
    g.tickStructures(0.5)
    assert(cover.hp > old - 100 && cover.hp < old)
    const walker = { ...p, input: { f: 1 } }
    for (let i = 0; i < 36; i++) move(g.map, walker, 1 / 30)
    assert(walker.x < cover.x)
    const shot = g.add(0, 'Shooter')
    const start = cover.hp
    g.bullet(shot, kits[0], -56, 1, 0, -1, 0, 0, 0)
    assert.equal(cover.hp < start, !!t)
    assert.equal(build(0), undefined)
    assert.equal(build(Math.PI), undefined)
    assert.equal(g.map.forts.length, 2)
    assert.equal(cover.hp, 0)
    assert.equal(p.lumen, 0)
    assert.match(build(0), /personal/)
    g.remove(p)
    g.tickStructures(0.2)
    assert.equal(g.map.forts.length, 0)
  }
})
test('A Spitter nurses other players and growths. A Ravager needs research and can bound away', () => {
  const g = new Game(5, false),
    p = g.add(1, 'Nurse'),
    q = g.add(1, 'Scout')
  p.lumen = 16
  q.lumen = 30
  assert.equal(g.command(p, { type: 'kit', k: 2 }), undefined)
  assert.match(g.command(q, { type: 'kit', k: 1 }), /Carapace/)
  g.teams[1].armor = true
  assert.equal(g.command(q, { type: 'kit', k: 1 }), undefined)
  run(g, 120)
  Object.assign(q, { x: -61, z: 2, hp: 30, yaw: Math.PI / 2 })
  Object.assign(p, { x: -61, z: 0 })
  g.fortify(p, Math.PI / 2)
  const b = g.map.forts[0]
  g.tickStructures(5)
  g.damage(b, 155)
  const damaged = b.hp
  p.input.skill = true
  run(g, 1)
  assert(q.hp >= 100 && b.hp > damaged)
  q.input = { f: -1, skill: true }
  run(g, 7)
  assert(q.x < -65)
})
test('All five primaries use a finite supply independent of the utility module', () => {
  for (let i = 0; i < 5; i++) {
    const g = new Game(5, false),
      p = g.add(0, 'Test')
    p.lumen = 60
    Object.assign(g.teams[0], { wings: true, mantle: true })
    const u = (i + 2) % utilities.length
    assert.equal(g.command(p, { type: 'kit', k: i, u }), undefined)
    assert.equal(p.u, u)
    assert.equal(p.k, i)
    const kit = role(p)
    Object.assign(p, { x: 0, z: 0, ammo: 1, reserve: 2 })
    p.input = { fire: true }
    run(g, 1)
    p.input = {}
    run(g, Math.ceil(kit.reload * 30) + 2)
    assert.equal(p.ammo, 2)
    assert.equal(p.reserve, 0)
    p.input = { fire: true }
    run(g, 100)
    assert.equal(p.ammo, 0)
    assert.equal(p.reload, 0)
  }
})
test('Destroying extraction shuts down an outpost and cuts off its spawn until the rig is restored', () => {
  const g = new Game(5, false),
    p = g.add(0, 'Warden')
  const n = g.points[1],
    pos = { x: 1, z: 10 }
  n.owner = 0
  n.value = -1
  g.nextAI = Infinity
  g.teams[0].funds = 500
  assert.match(g.action(0, 'gate', pos), /working rig/)
  const activate = () => {
    assert.equal(g.action(0, 'tap', n), undefined)
    const drill = g.buildings.at(-1)
    g.tickStructures(8)
    g.tick(1 / 30)
    return drill
  }
  const drill = activate()
  assert.equal(g.action(0, 'gate', pos), undefined)
  const gate = g.buildings.at(-1)
  g.spawn(p)
  assert(p.x < -60)
  g.tickStructures(7)
  g.spawn(p)
  assert(Math.abs(p.x) < 9)
  g.damage(drill, 3000)
  g.tick(1 / 30)
  assert(gate.offline)
  g.spawn(p)
  assert(p.x < -60)
  activate()
  assert(!gate.offline)
  g.spawn(p)
  assert(Math.abs(p.x) < 9)
})
test('Every Brood first-person rig has a complete indexed close-up mesh', async () => {
  const { default: limbs } = await import('../public/art/limbs.js')
  assert.equal(limbs.length, brood.length)
  for (const [k, [n, encoded]] of limbs.entries()) {
    const bytes = Buffer.from(encoded, 'base64')
    assert(n > 11000, brood[k].name)
    assert((bytes.length - 10 * n) / 6 > 25000)
    let near = -1,
      far = 1
    for (let i = 0; i < n; i++) {
      const offset = i * 10
      for (const j of [0, 2])
        assert(bytes.readInt16LE(offset + j) >= 0 && bytes.readInt16LE(offset + j) <= 26000)
      const z = bytes.readInt16LE(offset + 4) / 26000
      near = Math.max(near, z)
      far = Math.min(far, z)
    }
    assert(near - far > 0.13)
    for (let i = n * 10; i < bytes.length; i += 2) assert(bytes.readUInt16LE(i) < n)
  }
})

import { buildTime, progress, stage } from '../public/fieldworks.js'
test('Both armies must construct all support buildings before their services work', () => {
  for (const t of [0, 1])
    for (const kind of ['sentry', 'well', 'gate']) {
      const game = new Game(5, false, () => 0),
        p = game.add(t, 'Worker')
      game.buildings = game.buildings.filter((b) => !b.home)
      game.teams[t].funds = 500
      const pos = t ? { x: 66, z: -24 } : { x: -77, z: 38 }
      assert.equal(game.action(t, kind, pos), undefined)
      const b = game.buildings.at(-1)
      Object.assign(p, { ...pos, z: pos.z + 2, safe: 0, hp: 40, input: { work: true } })
      assert.equal(progress(b), 0)
      const stages = [stage(b)]
      const h = b.h
      game.damage(b, 12)
      for (const step of [0.34, 0.5]) {
        game.tickStructures((buildTime[kind] * step) / 2.3)
        stages.push(stage(b))
        assert.equal(p.hp, 40)
        assert.equal(b.cool, 1)
        assert(b.h > h && b.h < b.fullHeight)
      }
      assert.equal(new Set(stages).size, 3)
      game.tickStructures((buildTime[kind] * 0.17) / 2.3)
      assert.equal(stage(b), 'Online')
      assert.equal(b.h, b.fullHeight)
      assert(Math.abs(b.hp - (b.max - 12)) < 0.0001)
      if (kind === 'well') assert(p.hp > 40)
      if (kind === 'sentry') assert(b.cool < 1)
    }
})

test('A newly built structure blocks movement, carries a player standing on it and releases the footprint on destruction', () => {
  const g = new Game(5, false),
    p = g.add(0, 'Pilot')
  Object.assign(p, { x: -65, z: 0, input: { f: 1 }, yaw: Math.PI / 2 })
  g.teams[0].funds = 300
  Object.assign(g.points[3], { owner: 0, rig: 'online' })
  assert.equal(g.action(0, 'well', { x: -61, z: 0 }), undefined)
  const b = g.buildings.at(-1)
  const worker = g.add(0, 'Builder')
  Object.assign(worker, { x: b.x, z: b.z, input: {} })
  for (let i = 0; i < 160; i++) {
    g.tickStructures(1 / 30)
    move(g.map, p, 1 / 30)
    move(g.map, worker, 1 / 30)
  }
  assert(p.x < -62 && p.x > -63)
  assert.equal(worker.y, b.h)
  g.damage(b, b.max)
  g.tickStructures(1 / 30)
  assert.deepEqual(
    g.map.sites.map((s) => s.id),
    [g.buildings.find((b) => b.home).id],
  )
  for (let i = 0; i < 36; i++) move(g.map, p, 1 / 30)
  assert(p.x > -60)
})

test('Structure meshes use the authored heights, valid indices and 96 ascending construction layers', async () => {
  const { default: assets } = await import('../public/art/strongholds.js')
  assert.equal(Object.keys(assets).length, 12)
  const { tech } = await import('../public/world.js')
  for (const [key, [n, h, d, layers, stream]] of Object.entries(assets)) {
    const buf = Buffer.from(stream, 'base64')
    const kind = key.slice(0, -1)
    assert.equal(h, kind === 'core' ? 6.8 : kind === 'cover' ? works[+key.at(-1)].h : tech[kind].h)
    assert(n > 14000 && n < 65536 && d > 0)
    assert.equal(layers.length, 96)
    assert(layers.every((v, i) => v % 3 === 0 && (!i || v >= layers[i - 1])))
    assert.equal(buf.length, n * 14 + layers.at(-1) * 2)
    const indices = new Uint16Array(buf.buffer, buf.byteOffset + n * 14, layers.at(-1))
    assert(indices.every((i) => i < n))
  }
})

test('Tracking research requires extraction. Afterimage needs 18 consecutive ticks of actual lantern contact', () => {
  const { g, q, s } = stalk()
  const team = g.teams[0]
  team.funds = 200
  assert.match(g.action(0, 'tracking'), /active well/)
  team.rigs = 1
  assert.equal(g.action(0, 'tracking'), undefined)
  assert.equal(team.funds, 88)
  g.capture(41)
  assert(team.tracking)
  s.vision = true
  run(g, 17)
  assert.equal(q.marked, 0)
  s.yaw = Math.PI
  run(g, 1)
  assert.equal(q.illuminated, 0)
  s.yaw = 0
  run(g, 18)
  assert.equal(q.marked, 3)
  s.vision = false
  run(g, 91)
  assert.equal(q.marked, 0)
})
test('Blood trail needs a successful ambush on a player, and ordinary strikes cannot extend it', () => {
  const { g, q, s } = stalk()
  g.teams[1].tracking = true
  s.hp = s.max = 160
  q.input.skill = true
  run(g, 5)
  g.fire(q)
  assert.equal(s.marked, 6)
  run(g, 12)
  const left = s.marked
  g.fire(q)
  assert.equal(s.marked, left)
  assert(left < 6)
})
