import { muffledSteps } from './sight.js'
import { randomUUID } from 'node:crypto'
import { cell } from '../public/scouting.js'
import { gzipSync, gzip } from 'node:zlib'
import { promisify } from 'node:util'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { extname, resolve, sep } from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import { Game } from './game.js'
import { ReadyCheck, SideSwap } from './ready.js'
import { rewindTicks } from './hitboxes.js'
import { bileSeconds, clamp, teamSize, tech } from '../public/world.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const mime = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}
// Warm a compressed copy once per asset revision. Keep mesh compression off
// the simulation thread, even for the first wave of players joining a room.
const compress = promisify(gzip)
const packed = new Map()
async function sendFile(req, res, path, type) {
  const { mtimeMs, size } = await stat(path)
  const useGzip =
    type.startsWith('text/') && size > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  const revision = size + '-' + mtimeMs
  const etag = 'W/"' + revision + '"'
  res.setHeader('Vary', 'Accept-Encoding')
  res.setHeader('ETag', etag)
  res.setHeader('Cache-Control', /png|font/.test(type) ? 'public,max-age=604800' : 'no-cache')
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304)
    res.end()
    return
  }
  let body
  if (useGzip) {
    let item = packed.get(path)
    if (item?.revision !== revision) {
      item = { revision, data: readFile(path).then((data) => compress(data)) }
      packed.set(path, item)
    }
    res.setHeader('Content-Encoding', 'gzip')
    body = await item.data
  } else body = await readFile(path)
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length })
  res.end(body)
}
const clean = (s, n) =>
  typeof s === 'string'
    ? s
        .replace(/[<>\x00-\x1f]/g, '')
        .trim()
        .slice(0, n)
    : ''
const num = (n, min, max) => (Number.isFinite(n) ? clamp(n, min, max) : 0)
const channels = { front: teamSize }
const codeOK = (code) => typeof code === 'string' && /^[A-Z2-9]{6}$/.test(code)
const dt = 1 / 30
const send = (ws, data) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data))
}

export function start(
  port = Number(process.env.PORT || 3000),
  host = process.env.HOST || '0.0.0.0',
  Simulation = Game,
) {
  Game.prepareRoutes()
  const rooms = new Map()
  // Keep the actual avatar in the match over a brief network interruption.
  // A deliberate leave frees the slot immediately.
  const tickets = new Map()
  function release(ticket) {
    const seat = tickets.get(ticket)
    if (!seat) return
    const { room, p } = seat
    tickets.delete(ticket)
    room.check?.change(p, false)
    room.game.remove(p)
    if (!room.game.players.some((q) => !q.bot)) rooms.delete(room.code)
  }
  function info(code) {
    const g = rooms.get(code)?.game
    if (!g && !Object.hasOwn(channels, code)) return null
    return {
      code,
      size: g?.size || channels[code],
      bots: g?.bots ?? true,
      waiting: !!rooms.get(code)?.check,
      sideSwap: !!g?.sideSwap,
      round: g?.round || 1,
      counts: g ? [g.count(0, true), g.count(1, true)] : [0, 0],
      time: g?.time || 0,
    }
  }
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === '/rooms') {
        const id = url.searchParams.get('code')
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
        res.end(JSON.stringify(id ? info(id) : Object.keys(channels).map(info)))
        return
      }
      let file = url.pathname === '/' ? '/index.html' : url.pathname
      const base = /^\/(three\/build\/|@fontsource\/[\w-]+\/files\/)/.test(file) ? 'node_modules' : 'public'
      const path = resolve(root, base, '.' + file)
      const type = mime[extname(path)]
      if (!type || !path.startsWith(root + base + sep)) throw Error()
      await sendFile(req, res, path, type)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  const sockets = new WebSocketServer({ server, path: '/play', maxPayload: 4096 })
  sockets.on('connection', (ws) => {
    let room,
      ticket,
      p,
      credit = 120,
      chatAt = 0,
      actionAt = new Map(),
      received = Date.now()
    ws.missed = 0
    let probe,
      sent = -Infinity,
      rtt
    function measure() {
      const now = performance.now()
      if (now - sent < 2000) return
      sent = now
      probe = randomUUID()
      ws.ping(probe)
    }
    ws.on('pong', (data) => {
      ws.missed = 0
      if (!probe || data.toString() !== probe) return
      const sample = Math.min(350, performance.now() - sent)
      rtt = rtt === undefined ? sample : 0.7 * rtt + 0.3 * sample
      probe = null
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', (status) => {
      if (!p || !tickets.has(ticket)) return
      room.clients.delete(ws)
      if (status !== 1006) {
        release(ticket)
        return
      }
      p.input = {}
      p.detached = true
      room.check?.change(p, false)
      const team = room.game.teams[p.t]
      if (team.commander === p.id) team.commander = 0
      const seat = tickets.get(ticket)
      seat.deadline = Date.now() + 15000
      seat.ws = null
    })
    ws.on('message', (buf) => {
      if (p && !tickets.has(ticket)) return
      // A field client sending inputs is alive even if a control frame
      // was delayed while Chromium was preparing the first frame.
      if (p) ws.missed = 0
      const now = Date.now()
      credit = Math.min(120, credit + (now - received) * 0.08)
      received = now
      if (--credit < 0) return
      let m
      try {
        m = JSON.parse(buf)
      } catch {
        return
      }
      if (!m || typeof m.type !== 'string') return
      if (m.type === 'ping') {
        if (p) measure()
        send(ws, { type: 'pong', time: m.time })
        return
      }
      if (!p) {
        const code = m.code
        let size = typeof code === 'string' && Object.hasOwn(channels, code) ? channels[code] : 0
        if (!size && !codeOK(code)) return ws.close(4000, 'Invalid room')
        if (m.type === 'lookup') {
          send(ws, { type: 'lookup', room: info(code) })
          return
        }
        if (m.type !== 'join') return ws.close(4000, 'Invalid room')
        room = rooms.get(code)
        const seat = m.ticket && tickets.get(m.ticket)
        if (m.ticket && (!seat || seat.room !== room || seat.deadline <= now))
          return ws.close(4000, 'Reconnect window expired')
        if (!room) {
          if (!size && (!m.create || m.size !== teamSize)) return ws.close(4000, 'Room has closed')
          if (rooms.size >= 24) return ws.close(4000, 'Server at capacity')
          const game = new Simulation(size || m.size, !!size || m.bots !== false)
          game.networked = true
          if (!size && m.sideSwap === true) game.sideSwap = new SideSwap()
          const readyCheck = !size && (!!game.sideSwap || m.readyCheck !== false)
          room = { code, game, clients: new Set(), readyCheck, check: readyCheck ? new ReadyCheck() : null }
          rooms.set(code, room)
        } else if (m.create) return ws.close(4000, 'Code already taken')
        const g = room.game,
          a = g.count(0, true),
          b = g.count(1, true)
        const t = [0, 1].includes(m.team) ? m.team : a > b ? 1 : 0
        if (seat) {
          tickets.delete(m.ticket)
          if (seat.ws) {
            room.clients.delete(seat.ws)
            seat.ws.close(4001, 'Session resumed')
          }
          p = seat.p
          p.detached = false
          p.input = {}
          p.think = 0
        } else p = g.add(t, clean(m.name, 18) || 'Nomad')
        if (!p) return ws.close(4000, 'Team full')
        ticket = randomUUID()
        tickets.set(ticket, { room, p, ws, deadline: Infinity })
        ws.listener = p
        ws.beats = new WeakMap()
        ws.gzip = m.gzip === true
        room.clients.add(ws)
        room.check?.change(p, false)
        send(ws, { type: 'welcome', id: p.id, team: p.t, ticket, ...info(code) })
        measure()
        if (!seat && m.command) g.command(p, { type: 'command' })
        return
      }
      const g = room.game
      if ((g.sideSwap || m.round !== undefined) && m.round !== g.round) return
      if (room.check && m.type !== 'chat') {
        if (m.type === 'ready' && m.round === g.round) room.check.change(p, m.ready)
        return
      }
      if (m.type === 'input') {
        if (g.teams[p.t].commander === p.id || !p.hp) return
        p.yaw = num(m.yaw, -10000, 10000)
        p.pitch = num(m.pitch, -1.5, 1.5)
        p.seq = num(m.seq, 0, 1e9)
        p.vision = !!m.vision
        p.input = {
          rewind: rewindTicks(g.time, m.seen, rtt),
          f: num(m.f, -1, 1),
          r: num(m.r, -1, 1),
          jump: !!(m.jump || p.input.jump),
          climb: !!m.climb,
          held: !!m.fire,
          tap: !!(m.fire || p.input.tap),
          fire: !!m.fire,
          aim: !!m.aim,
          crouch: !!m.crouch,
          sprint: !!m.sprint,
          sneak: !!m.sneak,
          work: !!m.work,
          reload: !!(m.reload || p.input.reload),
          skill: !!(m.skill || p.input.skill),
        }
        p.lastInput = g.time
      } else if (m.type === 'chat' && now - chatAt > 450) {
        const text = clean(m.text, 128)
        if (text) {
          chatAt = now
          for (const client of room.clients)
            if (client.listener.t === p.t) send(client, { type: 'chat', name: p.name, text })
        }
      } else if (['kit', 'buy', 'command', 'act', 'fortify', 'help', 'ack'].includes(m.type)) {
        // Rapidly leaving command after a placement must not drop the key.
        if (m.type !== 'command' && now - (actionAt.get(m.type) || 0) < 75) return
        actionAt.set(m.type, now)
        const spatial = m.type === 'act' && m.kind !== 'order' && !tech[m.kind]?.seconds
        if (spatial && !g.surveys[p.t].memory[cell(g.map, m)]) {
          send(ws, { type: 'notice', text: 'Scout this ground first' })
          return
        }
        const error = g.command(p, m)
        if (error) send(ws, { type: 'notice', text: error })
      }
    })
  })

  let prev = performance.now(),
    elapsed = 0,
    step = 0
  const timer = setInterval(() => {
    const wall = Date.now()
    for (const [ticket, seat] of tickets) if (seat.deadline <= wall) release(ticket)
    const now = performance.now()
    elapsed += Math.min(0.25, (now - prev) / 1000)
    prev = now
    while (elapsed >= dt) {
      elapsed -= dt
      step++
      for (const room of rooms.values()) {
        const { game, clients } = room
        for (const p of game.players)
          if (!p.bot && !p.detached && game.teams[p.t].commander !== p.id && game.time - p.lastInput > 0.4)
            p.input = {}
        let lobby
        if (room.check) {
          lobby = room.check.step(game)
          if (!lobby) room.check = null
        }
        if (!lobby) {
          const round = game.round
          game.tick(dt)
          if (room.readyCheck && game.round !== round) {
            for (const ws of clients) ws.beats = new WeakMap()
            room.check = new ReadyCheck()
            lobby = room.check.step(game)
          }
        }
        if (step % 2 === 0) {
          const frame = game.snapshot()
          if (lobby) frame.lobby = { ...lobby, reports: game.previous }
          // Allies share one packet. Enemy positions do not cross blind partitions.
          const views = [],
            states = [],
            packets = []
          for (const ws of clients) {
            if (ws.readyState !== WebSocket.OPEN || ws.bufferedAmount >= 131072) continue
            const t = ws.listener.t
            const view = (views[t] ??= game.surveys[t].frame(game, frame))
            const steps = muffledSteps(game, ws.listener, view, ws.beats)
            const p = ws.listener
            const visor =
              p.visor &&
              p.hp &&
              !game.end &&
              game.teams[t].commander !== p.id &&
              game.time - p.visor[0] < bileSeconds
                ? p.visor
                : undefined
            if (steps.length || visor) {
              const privateFrame = JSON.stringify({ ...view, steps, visor })
              ws.send(ws.gzip ? gzipSync(privateFrame, { level: 1 }) : privateFrame)
              continue
            }
            const state = (states[t] ??= JSON.stringify(view))
            if (ws.gzip) packets[t] ??= gzipSync(state, { level: 1 })
            ws.send(ws.gzip ? packets[t] : state)
          }
        }
      }
    }
  }, 8)
  const ping = setInterval(() => {
    for (const ws of sockets.clients) {
      // Allow a joined client to miss one reply. The input timeout above
      // still stops movement within 400 ms of the last input.
      if (ws.missed >= (ws.listener ? 2 : 1)) ws.terminate()
      else {
        ws.missed++
        ws.ping()
      }
    }
  }, 15000)
  server.on('close', () => {
    clearInterval(timer)
    clearInterval(ping)
    sockets.close()
  })
  return server.listen(port, host)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = start()
  server.on('listening', () =>
    console.log('The Hollow Sun listening on http://localhost:' + server.address().port),
  )
}
