#!/usr/bin/env node
import { execFile, execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { isIPv4 } from 'node:net'
import { release } from 'node:os'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { start } from '../server/index.js'
import { lanAddress } from './lan.js'

function wsl(platform, kernel, env) {
  return platform === 'linux' && (env.WSL_DISTRO_NAME || env.WSL_INTEROP || /microsoft|wsl/i.test(kernel))
}

export function browserCommand(
  port,
  platform = process.platform,
  kernel = release(),
  env = process.env,
  host = 'localhost',
) {
  if (host !== 'localhost' && !isIPv4(host)) throw Error('Invalid game address')
  const url = `http://${host}:${port}/`
  if (platform === 'win32' || wsl(platform, kernel, env))
    return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Start-Process '${url}'`]]
  return [platform === 'darwin' ? 'open' : 'xdg-open', [url]]
}

async function hostGame(port) {
  const ip = process.env.LAN_IP
  if (!wsl(process.platform, release(), process.env)) {
    const address = lanAddress(ip)
    const server = start(port, address)
    await once(server, 'listening')
    return new URL(`http://${address}:${server.address().port}/`)
  }
  // Under WSL NAT only Windows owns the LAN IP. Run the simulation here
  // and let a small Windows process bind just that interface for this session.
  const path = fileURLToPath(new URL('./lan.js', import.meta.url))
  const script = execFileSync('wslpath', ['-w', path], { encoding: 'utf8' }).trim()
  const server = start(0, '127.0.0.1')
  await once(server, 'listening')
  const relay = spawn('node.exe', [script, String(server.address().port), String(port), ip || ''], {
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  relay.on('error', () => {
    console.error('LAN hosting from WSL needs Node.js on Windows. Make node.exe available on the WSL PATH.')
    process.exit(1)
  })
  relay.on('exit', (code) => {
    console.error('Windows LAN listener stopped.')
    process.exit(code ?? 1)
  })
  for await (const line of createInterface({ input: relay.stdout })) return new URL(line)
  throw Error('Windows LAN listener failed to start.')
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
  if (process.argv.includes('--host')) {
    const url = await hostGame(port)
    console.log('The Hollow Sun • LAN host')
    console.log('Open in a browser: ' + url.href)
    console.log('Match Browser → Join by IP: ' + url.host)
    console.log('Keep this terminal open. Press Ctrl+C to stop hosting.')
    if (!process.argv.includes('--no-open')) openBrowser(Number(url.port || 80), url.hostname)
    return
  }
  const reuse = await running(port)
  if (!reuse) {
    const server = start(port, '127.0.0.1')
    await once(server, 'listening')
    port = server.address().port
  }
  const url = `http://localhost:${port}/`
  console.log(`${reuse ? 'Reusing' : 'Started'} The Hollow Sun at ${url}`)
  openBrowser(port)
}

function openBrowser(port, host = 'localhost') {
  const url = `http://${host}:${port}/`
  const [command, args] = browserCommand(port, process.platform, release(), process.env, host)
  execFile(command, args, { windowsHide: true }, (error) => {
    if (error) console.warn(`Could not open the browser with ${command}. Open ${url} manually.`)
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  play().catch((error) => {
    console.error(
      error.code === 'EADDRINUSE'
        ? 'Game port in use. Set PORT to a free port and try again.'
        : error.message,
    )
    process.exit(1)
  })
}
