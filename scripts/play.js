#!/usr/bin/env node
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { release } from 'node:os'
import { fileURLToPath } from 'node:url'
import { start } from '../server/index.js'

export function browserCommand(port, platform = process.platform, kernel = release(), env = process.env) {
  const url = `http://localhost:${port}/`
  const wsl =
    platform === 'linux' && (env.WSL_DISTRO_NAME || env.WSL_INTEROP || /microsoft|wsl/i.test(kernel))
  if (platform === 'win32' || wsl)
    return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Start-Process '${url}'`]]
  return [platform === 'darwin' ? 'open' : 'xdg-open', [url]]
}

// Check the public room before spending time building the navigation graphs.
async function running(port) {
  if (!port) return false
  const response = await fetch(`http://127.0.0.1:${port}/rooms?code=front`, {
    signal: AbortSignal.timeout(2000),
    redirect: 'manual',
  }).catch((error) => {
    if (error.cause?.code === 'ECONNREFUSED') return null
    throw error
  })
  if (!response) return false
  const room = response.ok && (await response.json().catch(() => null))
  if (room?.code === 'front' && room.size === 5 && Array.isArray(room.counts)) return true
  throw new Error(`Another service is using port ${port}. Set PORT to a free port and try again.`)
}

async function play() {
  let port = Number(process.env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT')
  const reuse = await running(port)
  if (!reuse) {
    const server = start(port, '127.0.0.1')
    await once(server, 'listening')
    port = server.address().port
  }
  const url = `http://localhost:${port}/`
  console.log(`${reuse ? 'Reusing' : 'Started'} The Hollow Sun at ${url}`)
  const [command, args] = browserCommand(port)
  execFile(command, args, { windowsHide: true }, (error) => {
    if (error) console.warn(`Could not open the browser with ${command}. Open ${url} manually.`)
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  play().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
