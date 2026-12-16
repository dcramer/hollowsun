// Render controlled match states with the shipping simulation and camera.
// SEQUENCE=1 also exports a 24 fps time lapse, suitable for ffmpeg.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { start } from '../server/index.js'

const directory = process.env.CAPTURE_DIR || 'captures'
const movie = process.env.SEQUENCE
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  channel: 'chromium',
  args: [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--mute-audio',
    ...(process.platform === 'linux' && process.env.DISPLAY
      ? ['--ozone-platform=x11', '--use-gl=angle', '--use-angle=gl']
      : []),
  ],
})
const server = start(0, '127.0.0.1')
try {
  await once(server, 'listening')
  const g = new Game(5, false, () => 0)
  const node = g.points[1]
  const eye = g.add(0, 'Observer')
  Object.assign(eye, { x: -2.25, z: -10.48, y: 0, pitch: -0.21, yaw: 2.994, vision: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 960))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(90000)
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.evaluate(async () => {
    const { View } = await import('/render.js'),
      { arena, openingBases, setBases } = await import('/world.js'),
      { texturesReady } = await import('/assets.js'),
      { energize } = await import('/power.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#battle').hidden = false
    const canvas = document.querySelector('#world')
    const v = new View(canvas, arena())
    if (v.software) throw Error('Hardware WebGL 2 required')
    await texturesReady()
    setBases(v.map, openingBases(0))
    v.camera.fov = 74
    v.hands.drawTime = 2
    window.paint = ({ state, p, video, still }) => {
      const { light, infestation, faults } = state
      energize(v.map, light, faults, infestation)
      state.players = [p]
      const draw = () =>
        v.draw(state, p, false, { quality: 1, fov: 74, shake: false }, 1 / 60, state.time + 1, false)
      draw()
      window.measure = async () => {
        const samples = []
        let last = performance.now()
        for (let i = 0; i < 210; i++) {
          await new Promise(requestAnimationFrame)
          state.time += 1 / 60
          draw()
          const now = performance.now()
          if (i >= 30) samples.push(now - last)
          last = now
        }
        samples.sort((a, b) => a - b)
        return {
          width: canvas.width,
          height: canvas.height,
          frames: samples.length,
          median: samples[90],
          p95: samples[171],
        }
      }
      if (still) {
        v.hands.drawTime = 2
        state.time += 0.88
        draw()
      }
      if (v.renderer.getContext().isContextLost()) throw Error('WebGL context lost')
      return video ? canvas.toDataURL('image/jpeg', 0.97) : canvas.toDataURL('image/png')
    }
  })
  const startRoot = () => {
    Object.assign(node, { owner: 1, value: 1 })
    assert.equal(g.action(1, 'tap', node), undefined)
    const b = g.buildings.at(-1)
    Object.assign(b, { build: 0, h: b.fullHeight, hp: b.max })
    return b
  }
  let runner
  function advance(time) {
    // Use fixed server steps. Only advance structure and territory logic for
    // this study so a single observer can't capture the disconnected site.
    while (g.time < time - 1e-5) {
      const dt = Math.min(time - g.time, 1 / 30)
      g.time += dt
      g.tickStructures(dt)
      node.rig = g.buildings.some((b) => b.site === 'B' && !b.build) ? 'online' : null
      g.infestation.update(g, dt)
    }
  }
  async function capture(name, config = {}, video = false) {
    const p = { ...eye, ...config, input: {} }
    const state = {
      time: g.time,
      players: [],
      points: g.points,
      buildings: g.buildings,
      effects: [],
      light: g.map.current,
      infestation: g.map.infestation,
      faults: g.map.faults,
    }
    const url = await page.evaluate((opts) => window.paint(opts), { state, p, video, still: !video })
    assert.deepEqual(errors, [])
    const data = Buffer.from(url.split(',')[1], 'base64')
    assert(data.length > 24000, 'Empty camera frame')
    await writeFile(join(directory, name + (video ? '.jpg' : '.png')), data)
    if (!video || Number(name) % 48 === 0) console.log(name, g.time.toFixed(1))
  }
  await capture('clean')
  const root = startRoot()
  advance(0.1)
  await capture('seed')
  const grow = () => {
    assert.equal(g.action(1, 'runner', { x: -2, z: -6.8 }), undefined)
    runner = g.buildings.at(-1)
  }
  if (movie) {
    for (let i = 0; i < 432; i++) {
      const s = i / 24
      if (i === 144) grow()
      if (i === 264) g.damage(root, root.max + 10)
      advance(0.1 + Math.min(6, s) * 2.5 + Math.min(5, Math.max(0, s - 6)) + Math.max(0, s - 11) * 9)
      const drift = Math.sin((Math.PI * i) / 432)
      await capture(
        String(i).padStart(4, '0'),
        { x: -2.25 - 0.65 * drift, yaw: 2.994 - 0.054 * drift, pitch: -0.21 - 0.099 * drift },
        true,
      )
    }
    assert(!g.buildings.includes(runner))
  } else {
    advance(5.5)
    await capture('creep')
    advance(15)
    await capture('mature')
    await capture('shadow', { vision: false })
    await capture('adaptation', { vision: false, t: 1 })
    grow()
    advance(20)
    assert(!runner.build && !runner.offline)
    await capture('cyst')
    g.teams[1].industry = true
    advance(41)
    const wall = { x: -2.8, z: -7.5, yaw: -0.23, pitch: -0.24 }
    await capture('wall', wall)
    if (process.env.MEASURE) console.log('Colonized room', await page.evaluate(() => window.measure()))
    g.infestation.purge(g, { x: -1.7, z: -6.75 })
    advance(42)
    await capture('purged')
    await capture('stripped', wall)
    advance(68)
    await capture('restored')
    g.damage(root, root.max + 10)
    advance(69)
    assert(runner.offline)
    await capture('starved')
    advance(100)
    await capture('wither')
    advance(129)
    await capture('reclaimed')
  }
} finally {
  await browser.close()
  server.close()
}
