import { teamSize } from './world.js'

// A bare address uses the game's default port. A copied invite is already
// a complete origin and may use the default HTTP or HTTPS port instead.
export function destination(address, room = '') {
  const input = address.trim()
  const link = /^https?:\/\//i.test(input)
  const invalid = 'Enter an IP address, IP:port or a match invite link.'
  const match = input.match(
    /^(?:https?:\/\/)?(localhost|(?:\d{1,3}\.){3}\d{1,3}|\[[\da-f:.]+\])(?::(\d{1,5}))?\/?(?:\?room=([a-z\d]+))?$/i,
  )
  if (!match) throw Error(invalid)
  const [, host, port, invite] = match
  if (port && (+port < 1 || +port > 65535)) throw Error('Choose a port between 1 and 65535.')
  let url
  try {
    url = new URL(link ? input : 'http://' + host + ':' + (port || 3000))
  } catch {
    throw Error(invalid)
  }
  if (!host.startsWith('[') && url.hostname !== host.toLowerCase()) throw Error(invalid)
  const code = (room.trim() || invite || 'front').toUpperCase()
  if (invite && invite.toUpperCase() !== code) throw Error('The room code differs from the invite link.')
  if (code !== 'FRONT' && !/^[A-Z2-9]{6}$/.test(code)) throw Error('Use a six-character room code.')
  return { origin: url.origin, code: code === 'FRONT' ? 'front' : code }
}

export function socketURL(origin) {
  const url = new URL('/play', origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

// Query the selected game server directly. No seat is taken and no local
// server has to forward requests on behalf of a browser.
export function lookup({ origin, code }, signal) {
  return new Promise((resolve, reject) => {
    const offline = 'Host unreachable. Check the IP, port and whether the host is running.'
    let ws
    try {
      ws = new WebSocket(socketURL(origin))
    } catch {
      return reject(Error(offline))
    }
    const abort = () => finish('Cancelled')
    const timer = setTimeout(() => finish(offline), 5000)
    function finish(error, result) {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      ws.onclose = ws.onmessage = ws.onopen = null
      ws.close()
      if (error) reject(Error(error))
      else resolve(result)
    }
    signal?.addEventListener('abort', abort, { once: true })
    ws.onclose = () => finish(offline)
    ws.onopen = () => ws.send(JSON.stringify({ type: 'lookup', code }))
    ws.onmessage = ({ data }) => {
      let reply
      try {
        reply = JSON.parse(data)
      } catch {
        return finish('That address did not return a game room.')
      }
      const r = reply?.room
      if (reply?.type === 'lookup' && r === null) return finish('Room unavailable. Check the room code.')
      if (
        reply?.type !== 'lookup' ||
        r?.code !== code ||
        r.size !== teamSize ||
        !Array.isArray(r.counts) ||
        r.counts.length !== 2 ||
        !r.counts.every((n) => Number.isInteger(n) && n >= 0 && n <= teamSize)
      )
        return finish('That address did not return a game room.')
      if (r.counts.every((n) => n === teamSize)) return finish('All ten seats are taken.')
      finish(null, {
        origin,
        code,
        size: teamSize,
        counts: r.counts,
        waiting: !!r.waiting,
        sideSwap: !!r.sideSwap,
        round: Number.isInteger(r.round) ? r.round : 1,
      })
    }
  })
}
