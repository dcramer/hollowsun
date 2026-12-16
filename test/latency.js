// Ten independent socket clients with delayed downstream snapshots,
// upstream controls and native heartbeats. No browser clock is trusted.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import WebSocket from 'ws'

async function until(predicate) {
  const timeout = performance.now() + 8000
  while (!predicate()) {
    if (performance.now() > timeout) throw Error('Timed out: ' + predicate)
    await sleep(10)
  }
}
export async function delayedMatch(url, currentGame) {
  const users = []
  const open = async (i, ticket) => {
    const socket = new WebSocket(url, { autoPong: false })
    const link = { socket, chats: [], delay: 15 + 8 * i, first: null }
    users[i] = link
    // Keep the writes ordered while varying the round trip by up to 12 ms.
    let phase = 0
    const jitter = () => (++phase % 3) * 3
    link.send = (m) =>
      setTimeout(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m))
      }, link.delay + jitter())
    socket.on('ping', (data) =>
      setTimeout(() => {
        if (socket.readyState === WebSocket.OPEN) socket.pong(data)
      }, 2 * link.delay),
    )
    socket.on('message', (buf, binary) => {
      const data = JSON.parse(binary ? gunzipSync(buf) : buf)
      setTimeout(() => {
        if (data.type === 'welcome') link.info = data
        else if (data.type === 'chat') link.chats.push(data.text)
        else if (data.players) {
          link.state = data
          if (data.time > 0 && !data.lobby) link.first ??= data.time
        }
      }, link.delay + jitter())
    })
    await once(socket, 'open')
    link.send({
      type: 'join',
      name: 'Crew ' + i,
      code: 'LAUNCH',
      create: !i && !ticket,
      bots: false,
      sideSwap: true,
      readyCheck: false,
      team: i % 2,
      size: 5,
      ticket,
      gzip: i % 2 === 0,
    })
    await until(() => link.info && link.state)
    return link
  }
  const ready = (u, value = true) => u.send({ type: 'ready', round: u.state.round, ready: value })
  try {
    const lead = await open(0)
    const game = currentGame()
    assert(lead.info.sideSwap)
    const original = game.opening
    const p = game.players[0]
    const start = [p.x, p.z, p.ammo, game.teams[0].funds]
    ready(lead)
    lead.send({ type: 'input', f: 1, fire: true, round: 1 })
    lead.send({ type: 'command' })
    await Promise.all(Array.from({ length: 9 }, (_, i) => open(i + 1)))
    await until(() => users.every((u) => u.state.players.length === 10))
    assert.deepEqual([p.x, p.z, p.ammo, game.teams[0].funds], start)
    assert.equal(game.time, 0)
    assert.equal(game.teams[0].commander, 0)
    for (const u of users.slice(1)) ready(u)
    await until(() => users.every((u) => u.state.lobby?.countdown === 3))
    const lost = users[9]
    lost.socket.terminate()
    await until(() => lead.state.lobby?.reconnecting.includes(lost.info.id))
    assert.equal(lead.state.lobby.countdown, 0)
    const resumed = await open(9, lost.info.ticket)
    assert.equal(resumed.info.id, lost.info.id)
    assert.equal(game.time, 0)
    assert(!resumed.state.lobby.ready.includes(resumed.info.id))
    ready(resumed)
    await until(() => users.every((u) => u.first !== null))
    assert.equal(new Set(users.map((u) => u.first)).size, 1, 'All ten saw the same first simulation tick')
    assert(game.time < 1)
    const samples = []
    for (let i = 0; i < 20; i++) {
      for (const u of users)
        u.send({ type: 'input', seq: i + 1, round: 1, seen: u.state.time, f: 1, fire: i % 4 === 1 })
      await sleep(33)
      const far = game.players.find((q) => q.id === resumed.info.id)
      if (far.input.rewind) samples.push(far.input.rewind)
    }
    await until(() => game.players.every((q) => q.seq === 20))
    assert.notEqual(p.ammo, start[2])
    assert(samples.length && Math.max(...samples) <= 6 && Math.max(...samples) >= 4)
    assert(p.input.rewind <= 4)
    // Fire from the delayed client at the actual snapshot it received. Move
    // the target off that line while the input is in flight. A second shot
    // after the crossing should miss, with neither avatar rolled back.
    const client = users[8]
    const shooter = game.players.find((q) => q.id === client.info.id)
    const target = game.players.find((q) => q.id === resumed.info.id)
    const still = { vx: 0, vy: 0, vz: 0, y: 0, safe: 0, z: -6, pitch: 0, yaw: Math.PI / 2, input: {} }
    Object.assign(shooter, still, { x: -60, input: {}, cool: 0, bloom: 0 })
    Object.assign(target, still, { x: -55 })
    await sleep(520)
    const shoot = (seq) => {
      const input = {
        type: 'input',
        round: 1,
        seen: client.state.time,
        aim: true,
        yaw: Math.PI / 2,
        pitch: Math.atan2(0.31 - 1.58, 5),
      }
      client.send({ ...input, seq, fire: true })
      client.send({ ...input, seq: seq + 1, fire: false })
    }
    assert.equal(client.state.players.find((row) => row[0] === target.id)[5], -6)
    const ammo = shooter.ammo
    shoot(21)
    target.z = -4
    await until(() => shooter.ammo < ammo)
    assert.equal(target.hp, target.max - 27)
    assert.equal(target.z, -4)
    await sleep(520)
    shoot(23)
    await until(() => shooter.ammo === ammo - 2)
    assert.equal(target.hp, target.max - 27)
    console.log('Passed delayed crossing hit and miss after the history window')
    game.cores[1].hp = 0
    await until(() => users.every((u) => u.state.end?.winner === 0))
    game.end.reset = game.time + 0.02
    await until(() => users.every((u) => u.state.round === 2 && u.state.lobby))
    assert.equal(game.opening, original)
    const reports = lead.state.lobby.reports
    assert.equal(reports.length, 1)
    for (const [i, u] of users.entries()) {
      const t = 1 - (i % 2)
      const row = u.state.players.find((q) => q[0] === u.info.id)
      assert.equal(row[1], t)
      assert.equal(u.state.teams[t].funds, 84)
      assert.equal(u.state.teams[1 - t].funds, undefined)
      assert.deepEqual(
        u.state.buildings.filter((b) => b.kind === 'core').map((b) => b.t),
        [t],
      )
      assert.deepEqual(u.state.lobby.ready, [])
      assert.equal(u.state.calls.length, 0)
    }
    assert.equal(reports[0].sides[1].minHumans, 5)
    lead.send({ type: 'chat', round: 1, text: 'previous' })
    lead.send({ type: 'ready', round: 1, ready: true })
    await sleep(220)
    assert.deepEqual(lead.state.lobby.ready, [])
    assert.equal(game.time, 0)
    lead.send({ type: 'chat', round: 2, text: 'new side' })
    await until(() => users.every((u, i) => i % 2 || u.chats.length))
    await sleep(170)
    for (const [i, u] of users.entries()) assert.deepEqual(u.chats, i % 2 ? [] : ['new side'])
    resumed.socket.terminate()
    await until(() => lead.state.lobby?.reconnecting.includes(resumed.info.id))
    const returner = await open(9, resumed.info.ticket)
    assert.equal(returner.info.team, 0)
    assert.equal(returner.info.id, resumed.info.id)
    assert.deepEqual(returner.state.lobby.reports, reports)
    for (const u of users) ready(u)
    await until(() => users.every((u) => !u.state.lobby))
    assert(!lead.state.reports && !lead.state.end && !lead.state.totals)
    lead.send({ type: 'command', round: 1 })
    await sleep(130)
    assert.equal(game.teams[1].commander, 0)
    lead.send({ type: 'command', round: 2 })
    await until(() => game.teams[1].commander === p.id)
    const raid = Math.round(game.time)
    game.damage(game.cores[0], 1e6)
    await until(() => users.every((u) => u.state.end?.reports.length === 2))
    const pair = lead.state.end.reports
    assert.deepEqual(
      pair.map((r) => r.winner),
      [0, 1],
    )
    assert.equal(pair[1].sides[1].firstRaid, raid)
    game.end.reset = game.time + 0.02
    await until(() => users.every((u) => u.state.round === 3 && u.state.lobby))
    assert.notEqual(game.opening, original)
    assert.deepEqual(lead.state.lobby.reports, pair)
    assert.equal(p.t, 0)
    console.log('Passed paired side switch, hidden state, chat, rejoin and two-round report')
    console.log(
      'Passed synchronized 5v5, 30–174 ms simulated RTT plus jitter, cancellation on disconnect, rejoin, bounded rewind and reset',
    )
  } finally {
    for (const u of users) u?.socket.terminate()
  }
}
