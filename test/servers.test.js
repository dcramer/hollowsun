import assert from 'node:assert/strict'
import test from 'node:test'
import { destination, socketURL } from '../public/servers.js'

test('A bare IP joins Frontline on the game port, with overrides for custom servers and private matches', () => {
  assert.deepEqual(destination(' 192.168.1.2 '), { origin: 'http://192.168.1.2:3000', code: 'front' })
  assert.deepEqual(destination('10.8.1.2:3005', ' kavr2a '), {
    origin: 'http://10.8.1.2:3005',
    code: 'KAVR2A',
  })
  assert.equal(destination('[fd00::13]').origin, 'http://[fd00::13]:3000')
  assert.equal(socketURL('http://[fd00::13]:8000'), 'ws://[fd00::13]:8000/play')
  assert.equal(socketURL('https://192.168.1.7'), 'wss://192.168.1.7/play')
})

test('Invites retain their protocol, port and room', () => {
  assert.deepEqual(destination('http://192.168.1.22:3011/?room=ABCDEF'), {
    origin: 'http://192.168.1.22:3011',
    code: 'ABCDEF',
  })
  assert.equal(destination('https://10.2.3.4/?room=front').origin, 'https://10.2.3.4')
  assert.equal(destination('192.168.1.5/?room=abcdef').code, 'ABCDEF')
  assert.throws(() => destination('http://localhost:3000/?room=ABCDEF', 'ABCDFG'), /differs/)
})

test('Reject malformed IPs, ports, invite paths, credentials and mistyped codes before connecting', () => {
  for (const value of [
    '',
    '192.168.1.256',
    '192.168.3.010',
    '127.1',
    'localhost:65536',
    '10.1.1.1:0',
    'file:///tmp/a',
    'http://host@10.0.0.1',
    'http://10.0.0.1/other',
    '127.0.0.1/?room=AA1',
  ])
    assert.throws(() => destination(value), value)
})
