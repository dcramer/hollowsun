// An isolated loopback match. Set up a late-round board without making clients
// wait several minutes for the first fragment. All actions go through sockets.
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import WebSocket from 'ws'
import { Game } from '../server/game.js'
import { delayedMatch } from './latency.js'
import { start } from '../server/index.js'
import { relay } from '../scripts/lan.js'
import { lookup } from '../public/servers.js'
import { arena, setPassages, tech, seams, siegeTime } from '../public/world.js'
let game
class Fixture extends Game {
  constructor(...args) {
    super(...args)
    game = this
    this.teams[0].funds = 400
  }
}
const server = start(0, '127.0.0.1', Fixture)
await once(server, 'listening')
const listener = relay(server.address().port).listen(0, '127.0.0.1')
await once(listener, 'listening')
const origin = 'http://127.0.0.1:' + listener.address().port
const clients = []
async function client(name, create = false, ticket, team = 0) {
  const ws = new WebSocket('ws://127.0.0.1:' + listener.address().port + '/play')
  clients.push(ws)
  const map = arena()
  const send = (msg) => ws.send(JSON.stringify(msg))
  const frames = []
  ws.on('message', (data, binary) => {
    const m = JSON.parse(binary ? gunzipSync(data) : data)
    if (m.players) {
      setPassages(map, m.phase)
      frames.push(m)
    }
  })
  await once(ws, 'open')
  send({
    type: 'join',
    ticket,
    code: 'VESTRY',
    name,
    team,
    k: 4,
    u: 4,
    gzip: create,
    size: 5,
    bots: false,
    readyCheck: false,
    command: create,
    create,
  })
  const [data] = await once(ws, 'message')
  const welcome = JSON.parse(data)
  return { id: welcome.id, ticket: welcome.ticket, ws, send, map, frames }
}
function waitFor(check) {
  return new Promise((resolve, reject) => {
    const limit = Date.now() + 6000
    const poll = setInterval(() => {
      if (check()) {
        clearInterval(poll)
        resolve()
      } else if (Date.now() > limit) {
        clearInterval(poll)
        reject(Error('Snapshot timeout ' + check))
      }
    }, 12)
  })
}
try {
  const rooms = await fetch(origin + '/rooms', { headers: { Connection: 'close' } }).then((r) => r.json())
  assert.equal(rooms[0].code, 'front')
  assert.deepEqual((await lookup({ origin, code: 'front' })).counts, [0, 0])
  await assert.rejects(lookup({ origin, code: 'VESTRY' }), /Room unavailable/)
  assert.equal(game, undefined)
  const a = await client('Keeper', true),
    b = await client('Scout')
  assert.deepEqual((await lookup({ origin, code: 'VESTRY' })).counts, [2, 0])
  console.log('Passed LAN HTTP and WebSocket forwarding and direct IP lookup without taking a seat')
  const both = (fn) => [a, b].every((c) => fn(c.frames.at(-1), c))
  await waitFor(() => both((m) => m?.players.length === 2))
  const row = (m, c) => m.players.find((q) => q[0] === c.id)
  const free = row(b.frames.at(-1), b)
  assert.deepEqual([free[2], free[45], free[30]], [0, 0, 4])
  assert(b.frames.at(-1).buildings.some((q) => q.home && q.kind === 'well'))
  game.players.find((p) => p.id === b.id).lumen = 34
  b.send({ type: 'kit', k: 1, u: 2, cost: 30 })
  await waitFor(() => both((m) => row(m, b)[2] === 1 && row(m, b)[45] === 2 && row(m, b)[30] === 4))
  a.send({ type: 'act', kind: 'power', x: 0, z: 0 })
  a.send({ type: 'command' })
  await waitFor(() => both((m) => !m.teams[0].commander))
  a.send({ type: 'command' })
  await waitFor(() => both((m) => m.teams[0].commander === a.id))
  await waitFor(() => both((m) => m.teams[0].project?.kind === 'power'))
  for (const c of [a, b]) assert(Math.abs(c.frames.at(-1).teams[0].funds - (400 - tech.power.cost)) < 3)
  game.teams[0].project.left = 0.01
  await waitFor(() => both((m) => m.teams[0].power))
  game.harvest = seams[0]
  await waitFor(() => both((m, c) => m.phase === 1 && c.map.phase === 1 && m.relic?.origin === 'A'))
  const scout = game.players.find((p) => p.id === b.id)
  Object.assign(scout, { x: game.relic.x, z: game.relic.z })
  await waitFor(() => both((m) => m.relic?.carrier === b.id))
  Object.assign(scout, { x: game.cores[0].x + game.cores[0].dx * 5, z: game.cores[0].z })
  await waitFor(() =>
    both((m) => !m.relic && m.teams[0].deliveries === 1 && m.teams[0].funds >= 400 - tech.power.cost + 70),
  )
  game.harvest = seams[1]
  await waitFor(() => both((m, c) => m.phase === 2 && c.map.phase === 2 && m.relic?.origin === 'C'))
  const late = await client('Late')
  await waitFor(() => late.map.phase === 2)
  assert.equal(late.map.walls.filter((b) => b.opens).length, 0)
  const original = game.players.find((q) => q.id === late.id)
  original.kills = 7
  original.lumen = 31
  late.ws.terminate()
  await waitFor(() => original.detached)
  const resumed = await client('Returning', false, late.ticket)
  await waitFor(() =>
    resumed.frames.at(-1)?.players.some((q) => q[0] === late.id && q[16] === 7 && q[30] >= 31),
  )
  assert.equal(resumed.id, late.id)
  assert.notEqual(resumed.ticket, late.ticket)
  assert.equal(original.detached, false)
  assert.equal(game.players.length, 3)
  assert(!JSON.stringify(b.frames.at(-1)).includes(resumed.ticket))
  resumed.ws.close(1000)
  await waitFor(() => game.players.length === 2)
  const hatchling = await client('Hatchling', false, undefined, 1)
  const view = () => hatchling.frames.at(-1)
  await waitFor(() => view()?.players.length === 3)
  assert.equal(row(view(), hatchling)[2], 0)
  game.players.find((p) => p.id === hatchling.id).lumen = 16
  hatchling.send({ type: 'kit', k: 2, cost: 12 })
  await waitFor(() => row(view(), hatchling)[46] > 0)
  const growing = row(view(), hatchling)
  assert.deepEqual([growing[2], growing[22], growing[30]], [0, 2, 4])
  await waitFor(() => both((m) => row(m, hatchling)?.[46] === null))
  await waitFor(() => row(view(), hatchling)[2] === 2 && row(view(), hatchling)[46] === 0)
  console.log('Passed forced free spawns, Armory purchase and hidden Brood growth over sockets')
  const spitter = game.players.find((p) => p.id === hatchling.id)
  Object.assign(spitter, { x: -5, y: 0, z: 0, yaw: Math.PI / 2, pitch: 0.056 })
  Object.assign(scout, { x: 6, y: 0, z: 0, yaw: -Math.PI / 2, pitch: 0, safe: 0 })
  game.fire(spitter)
  await waitFor(() => b.frames.at(-1).visor)
  assert.equal(b.frames.at(-1).visor.length, 4)
  assert(!a.frames.some((m) => m.visor) && !hatchling.frames.some((m) => m.visor))
  await waitFor(() => !b.frames.at(-1).visor)
  console.log('Passed private Spitter impact and expiry over sockets')
  b.send({ type: 'help', round: 1 })
  await waitFor(() => both((m) => m.calls.some((call) => call.from === b.id)))
  const call = a.frames.at(-1).calls[0]
  a.send({ type: 'ack', round: 1, from: call.from, until: call.until })
  await waitFor(() => both((m) => m.calls[0]?.by === a.id))
  assert(!hatchling.frames.some((m) => m.calls.length || m.events.some(([kind]) => kind === 'radio')))
  console.log('Passed private support request and commander acknowledgement')
  game.time = siegeTime
  await waitFor(() => both((m) => m.time >= siegeTime))
  game.cores[1].hp = 0
  await waitFor(() => both((m) => m.end?.winner === 0))
  game.end.reset = game.time + 0.05
  await waitFor(() => both((m, c) => m.round === 2 && m.phase === 0 && !m.relic && c.map.phase === 0))
  console.log(
    'Passed research spend, gate phases, delivery, late join, reconnection, leave, victory and reset over compressed and plain WebSockets',
  )
  await delayedMatch('ws://127.0.0.1:' + server.address().port + '/play', () => game)
} finally {
  for (const client of clients) client.terminate()
  listener.close()
  server.close()
}
