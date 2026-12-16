import assert from 'node:assert/strict'
import test from 'node:test'
import { browserCommand } from '../scripts/play.js'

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
