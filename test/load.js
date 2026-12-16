// Exercise the same server and WebSocket protocol used by the browser, on loopback.
import { gunzipSync } from 'node:zlib'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import { start } from '../server/index.js'

const server = start(0, '127.0.0.1')
await once(server, 'listening')
const url = 'ws://127.0.0.1:' + server.address().port + '/play'

async function run(size, code) {
  const clients = [],
    duration = Number(process.env.SECONDS_PER_TEST || 8)
  let loop
  const connect = (i) => {
    const ws = new WebSocket(url)
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'join', code, gzip: true, name: 'Load ' + i, k: i % 3, team: i % 2 })),
    )
    return ws
  }
  try {
    let count = 0,
      bytes = 0,
      shots = 0,
      actions = 0
    await Promise.all(
      Array.from(
        { length: size * 2 },
        (_, i) =>
          new Promise((resolve, reject) => {
            const ws = connect(i)
            clients.push(ws)
            ws.frames = 0
            ws.on('error', reject)
            ws.on('message', (buf, binary) => {
              const data = JSON.parse(binary ? gunzipSync(buf) : buf)
              if (data.type === 'welcome') {
                ws.id = data.id
                resolve()
                return
              }
              if (!data.players) return
              if (ws.warm) {
                ws.frames++
                bytes += buf.length
                count++
                if (!i) {
                  shots += data.events.filter((e) => e[0] === 'shot').length
                  actions += data.events.filter((e) => e[0] === 'tech').length
                }
              }
              ws.state = data
            })
          }),
      ),
    )
    const extra = connect(size * 2)
    const [status, why] = await once(extra, 'close')
    assert.equal(status, 4000)
    assert.equal(why.toString(), 'Team full')
    assert.equal(new Set(clients.map((c) => c.id)).size, size * 2)
    clients.forEach((c) => (c.warm = true))
    const startTime = performance.now()
    let seq = 0
    for (const c of clients.slice(0, 2)) c.send('{"type":"command"}')
    loop = setInterval(() => {
      seq++
      clients.forEach((c, i) => {
        if (i < 2) {
          if (seq === 9) {
            const home = c.state.buildings.find((b) => b.kind === 'core' && b.t === i)
            c.send(JSON.stringify({ type: 'act', kind: 'surge', x: home.x, z: home.z }))
          }
          if (seq === 17) c.send('{"type":"act","kind":"order","x":0,"z":0,"ids":[]}')
          return
        }
        c.send(
          JSON.stringify({
            type: 'input',
            round: c.state?.round,
            seen: c.state?.time,
            seq,
            yaw: ((i % 2 ? -1 : 1) * Math.PI) / 2 + Math.sin(seq / 31 + i) * 0.26,
            pitch: 0,
            f: 1,
            r: Math.sin(seq / 12 + i),
            fire: seq % 3 !== 1,
            jump: seq % 35 === 0,
            skill: seq === 21,
          }),
        )
      })
    }, 1000 / 30)
    await wait(duration * 1000)
    const elapsed = (performance.now() - startTime) / 1000
    const frames = clients.map((c) => c.frames)
    const state = clients[0].state
    assert.equal(state.players.filter((q) => !q[20]).length, clients.length)
    for (const t of [0, 1]) assert.equal(state.players.filter((q) => q[1] === t).length, size)
    assert.ok(clients.every((c) => c.readyState === 1 && c.frames > elapsed * 12))
    assert.ok(shots > clients.length)
    assert.equal(actions, 1) // Opposing support commands stay private.
    console.log(
      JSON.stringify({
        players: clients.length,
        seconds: +elapsed.toFixed(2),
        minUpdatesPerSec: +(Math.min(...frames) / elapsed).toFixed(1),
        avgUpdatesPerSec: +(count / clients.length / elapsed).toFixed(1),
        shots,
        outboundMbps: +((bytes * 8) / 1e6 / elapsed).toFixed(2),
        extraPlayer: why.toString(),
      }),
    )
  } finally {
    clearInterval(loop)
    clients.forEach((c) => c.terminate())
    await wait(100)
  }
}
try {
  await run(5, 'front')
} finally {
  server.close()
}
