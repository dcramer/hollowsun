import assert from 'node:assert/strict'
import test from 'node:test'
import kit from '../public/art/station.js'
import { arena } from '../public/world.js'

test('Station exports preserve plate registration and triangle materials across distance levels', () => {
  for (const name of [
    'access',
    'relay',
    'freight',
    'intake',
    'manifold',
    'trunk',
    'vessel',
    'sensor',
    'sterile',
    'bracket',
  ]) {
    const counts = []
    const faces = []
    for (const suffix of ['', 'Far']) {
      const [vertices, packed] = kit[name + suffix]
      const data = Buffer.from(packed, 'base64')
      const start = vertices * 11
      assert(vertices > 0 && vertices < 65536)
      assert.equal((data.length - start) % 6, 0)
      counts.push((data.length - start) / 6)
      const layers = new Set()
      for (let p = start; p < data.length; p += 6) {
        const indices = [0, 2, 4].map((delta) => data.readUInt16LE(p + delta))
        const finish = data[indices[0] * 11 + 9]
        assert(finish <= 6)
        for (const i of indices) {
          assert(i < vertices)
          assert.equal(data[i * 11 + 9], finish)
          assert(data[i * 11 + 10] <= 127)
        }
        if (finish) layers.add(finish)
      }
      faces.push([...layers].sort())
    }
    assert(counts[0] > counts[1] && counts[1] > 0, name)
    assert.deepEqual(faces[0], faces[1], name)
  }
})

test('Short partition piers preserve their room-facing axis and the long duct walls identify their clear side', () => {
  const { walls, s, vents } = arena()
  const piers = walls.filter((w) => w.kind === 'wall' && w.axis !== undefined)
  for (const w of piers) assert.equal(w.axis ? w.d : w.w, 4 * s)
  assert(piers.some((w) => w.axis && w.w < w.d))
  assert(piers.some((w) => !w.axis && w.d < w.w))
  for (const vent of vents.filter((v) => v.w > 4 * s)) {
    const cheeks = walls.filter((w) => w.x === vent.x && w.ductSide !== undefined)
    assert.deepEqual(
      cheeks.map((w) => w.ductSide),
      [-1, 1],
    )
    for (const w of cheeks) assert(Math.abs(w.z - vent.z - (w.ductSide * (vent.d + w.d)) / 2) < 1e-6)
  }
})
