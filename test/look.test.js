import test from 'node:test'
import assert from 'node:assert/strict'
import { MouseLook } from '../public/look.js'
const move = (timeStamp, movementX, movementY) => ({ timeStamp, movementX, movementY })
test('Pointer lock ignores single vertical warps while retaining horizontal aim and fine motion', () => {
  const mouse = new MouseLook()
  assert.deepEqual(mouse.move(move(100, 4, 520)), { dx: 4, dy: 0 })
  assert.deepEqual(mouse.move(move(103, 2, -1)), { dx: 2, dy: -1 })
  const events = [move(107, 1, -1), move(109, 2, -280), move(112, 3, -2)]
  assert.deepEqual(mouse.move({ ...move(112, 6, -283), getCoalescedEvents: () => events }), { dx: 6, dy: -3 })
  mouse.move(move(115, 0, 360))
  mouse.reset()
  assert.equal(mouse.move(move(119, 0, 120)).dy, 120)
})
test('A sustained high speed mouse flick retains its distance and stale jumps expire', () => {
  const mouse = new MouseLook()
  mouse.move(move(0, 2, 1))
  const deltas = [move(1, 153, 125), move(2, 164, 135), move(3, 167, 142)].map((s) => mouse.move(s))
  assert.equal(
    deltas.reduce((n, d) => n + d.dx, 0),
    484,
  )
  assert.equal(
    deltas.reduce((n, d) => n + d.dy, 0),
    402,
  )
  mouse.move(move(87, 0, 300))
  assert.equal(mouse.move(move(181, 0, 122)).dy, 122)
})
