import { isIPv4, createConnection, createServer } from 'node:net'
import { networkInterfaces } from 'node:os'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

// Bind one private interface. Don't accidentally publish the game on a
// public address or hand out a Docker or WSL virtual adapter to friends.
export function lanAddress(requested, interfaces = networkInterfaces()) {
  const allowed = (ip) => isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
  if (requested === '127.0.0.1') return requested
  for (const [name, entries] of Object.entries(interfaces)) {
    if (!requested && /^(docker|br-|veth|virbr|vEthernet|vmnet|VirtualBox|utun|tun\d|wg\d)/i.test(name))
      continue
    for (const { address, internal } of entries || [])
      if (!internal && allowed(address) && (!requested || address === requested)) return address
  }
  throw Error(
    'No matching private network adapter. Set LAN_IP to a local 10.x, 172.16–31.x or 192.168.x address.',
  )
}

// WSL forwards localhost connections from Windows. This Windows-side
// listener carries HTTP and WebSocket traffic to the same Linux game.
// It uses only Node built-ins and the parent owns its lifetime via stdin.
export function relay(targetPort) {
  return createServer((client) => {
    const host = createConnection(targetPort, '127.0.0.1')
    const close = () => {
      host.destroy()
      client.destroy()
    }
    for (const socket of [client, host]) {
      socket.setNoDelay(true)
      socket.on('error', close)
      socket.on('close', close)
    }
    client.pipe(host).pipe(client)
  })
}

async function bridge() {
  const [target, port, ip] = process.argv.slice(2)
  process.stdin.on('end', () => process.exit(0))
  process.stdin.resume()
  const address = lanAddress(ip)
  const url = 'http://127.0.0.1:' + Number(target) + '/rooms?code=front'
  // Windows registers newly bound WSL ports asynchronously.
  let room
  const deadline = Date.now() + 6000
  do {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(1000) }).catch(
      () => null,
    )
    if (response) {
      room = await response.json().catch(() => null)
      break
    }
    await wait(150)
  } while (Date.now() < deadline)
  if (room?.code !== 'front' || room.size !== 5)
    throw Error('Windows could not reach the WSL game. Check WSL localhost forwarding.')
  const server = relay(Number(target)).listen(Number(port), address)
  await once(server, 'listening')
  console.log('http://' + address + ':' + server.address().port + '/')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  bridge().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
