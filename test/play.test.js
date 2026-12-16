import assert from 'node:assert/strict'
import test from 'node:test'
import { browserCommand } from '../scripts/play.js'
import { lanAddress } from '../scripts/lan.js'

test('WSL uses the Windows browser even with a Linux display available', () => {
  const windows = browserCommand(3002, 'win32', '', {})
  assert.equal(windows[0], 'powershell.exe')
  assert.match(windows[1].at(-1), /Start-Process 'http:\/\/localhost:3002\/'/)
  assert.deepEqual(
    browserCommand(3002, 'linux', '6.6.87.2-microsoft-standard-WSL2', { DISPLAY: ':0' }),
    windows,
  )
  assert.deepEqual(browserCommand(3002, 'linux', 'custom', { WSL_DISTRO_NAME: 'Ubuntu' }), windows)
  assert.deepEqual(browserCommand(3002, 'linux', 'custom', { WSL_INTEROP: '/run/WSL/1_interop' }), windows)
})

test('Native Linux and macOS launch the local game with their desktop opener', () => {
  const url = 'http://localhost:3000/'
  assert.deepEqual(browserCommand(3000, 'linux', '6.9-generic', {}), ['xdg-open', [url]])
  assert.deepEqual(browserCommand(3000, 'darwin', '', {}), ['open', [url]])
})

test('LAN hosting uses a physical private address and accepts an explicit local interface', () => {
  const adapters = {
    lo: [{ address: '127.0.0.1', internal: true }],
    'vEthernet (WSL)': [{ address: '172.17.0.1' }],
    docker0: [{ address: '172.22.0.1' }],
    Ethernet: [{ address: '2001:db8::1' }, { address: '192.0.2.1' }],
    'Wi-Fi': [{ address: '192.168.1.18' }],
    en2: [{ address: '10.1.0.2' }],
  }
  assert.equal(lanAddress(undefined, adapters), '192.168.1.18')
  assert.equal(lanAddress('10.1.0.2', adapters), '10.1.0.2')
  assert.throws(() => lanAddress('10.1.0.3', adapters))
  assert.throws(() => lanAddress('0.0.0.0', adapters))
  assert.throws(() => lanAddress(undefined, { Ethernet: adapters.Ethernet }))
})

test('The host opens the address shared with other players', () => {
  const ip = '192.168.1.18'
  const url = 'http://' + ip + ':3080/'
  assert.deepEqual(browserCommand(3080, 'linux', '6.9', {}, ip), ['xdg-open', [url]])
  assert.equal(browserCommand(3080, 'linux', 'WSL2', {}, ip)[1].at(-1), "Start-Process '" + url + "'")
  assert.throws(() => browserCommand(3080, 'win32', '', {}, "bad'host"))
})
