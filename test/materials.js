// A fixed view across Fusion. Compare highlights against the floor in
// the same frame so changes to exposure don't masquerade as material fixes.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { start } from '../server/index.js'

const capture = process.env.CAPTURE_DIR
if (capture) await mkdir(capture, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] })
const server = start(0, '127.0.0.1')
try {
  await once(server, 'listening')
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 500))
  })
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.evaluate(async () => {
    const { View } = await import('/render.js')
    const { arena } = await import('/world.js')
    const { energize } = await import('/power.js')
    const { texturesReady } = await import('/assets.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#battle').hidden = false
    const canvas = document.querySelector('#world')
    const view = new View(canvas, arena())
    await texturesReady()
    const player = {
      id: 5,
      t: 0,
      k: 0,
      u: 0,
      x: -2.25,
      y: 0,
      z: -10.48,
      pitch: -0.105,
      yaw: Math.PI,
      hp: 125,
      max: 125,
      walk: 0,
      ground: true,
      crouch: 0,
      cd: 0,
      reload: 0,
      safe: 0,
      stalk: 0,
      ammo: 30,
    }
    const ravager = { ...player, id: 13, t: 1, k: 1, x: -1.15, z: -6.66, yaw: -0.39, pitch: 0 }
    const vanguard = { ...player, id: 14, k: 1, x: -3.13, z: -6.84, yaw: 0.45, pitch: 0 }
    const state = {
      players: [player, ravager, vanguard],
      buildings: [],
      points: view.map.points,
      effects: [],
      time: 0.405,
    }
    const frame = new OffscreenCanvas(innerWidth, innerHeight).getContext('2d', { willReadFrequently: true })
    function highlight(x, y, w, h) {
      // The 95th percentile of displayed luma ignores individual sparks.
      const { data } = frame.getImageData(x, y, w, h)
      const values = new Uint8Array(w * h)
      for (let i = 0; i < values.length; i++) {
        const j = i * 4
        values[i] = Math.round(0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2])
      }
      return values.sort()[Math.floor(values.length * 0.95)]
    }
    // Instantiate the starter kit, then skip its 380 ms draw animation.
    const draw = () => {
      view.camera.fov = 57
      view.draw(state, player, false, { quality: 1, fov: 57, shake: false }, 0.016, 5.72, false)
    }
    draw()
    view.hands.drawTime = 1
    // Reuse one frozen scene so lighting, particles and camera motion
    // cannot count towards the area covered by the moving film.
    window.visorCoverage = () => {
      const { quad, camera, u } = view.optics
      function pixels(age, x, y, seed) {
        u.stain.value.set(age, x, y, seed)
        view.renderer.render(quad, camera)
        frame.drawImage(canvas, 0, 0, innerWidth, innerHeight)
        return frame.getImageData(0, 0, innerWidth, innerHeight).data
      }
      const clear = pixels(-1, 0, 0, 0)
      function changed(...args) {
        const hit = pixels(...args)
        let count = 0
        for (let i = 0; i < hit.length; i += 4)
          if (
            Math.max(
              Math.abs(clear[i] - hit[i]),
              Math.abs(clear[i + 1] - hit[i + 1]),
              Math.abs(clear[i + 2] - hit[i + 2]),
            ) >= 12
          )
            count++
        return count / (innerWidth * innerHeight)
      }
      return {
        direct: changed(0.24, 0, 0, 11),
        side: changed(0.24, -0.7, 0.15, 2),
        draining: changed(1.45, 0, 0, 11),
        clear: changed(2.21, 0, 0, 11),
      }
    }
    window.sampleRoom = (mode) => {
      const power = mode === 'drill' || mode === 'brood'
      player.t = player.k = Number(mode === 'brood')
      player.vision = mode === 'lantern'
      energize(view.map, [0, power ? 2 : 0, 0, 0, 0], [0, power ? 0 : 1, 0, 0, 0])
      draw()
      frame.drawImage(canvas, 0, 0, innerWidth, innerHeight)
      // Locate the two sight lights. Without it the cuff sample could be deck.
      if (!player.t) {
        const { data } = frame.getImageData(965, 504, 144, 64)
        let inlay = 0
        for (let j = 0; j < data.length; j += 4) {
          if (data[j + 2] > 65 && data[j + 1] > data[j] + 35) inlay++
        }
        if (inlay < 100) throw Error('Starter kit missing from ' + mode)
      }
      // The battery-powered readout must stay legible even if no light
      // reaches the adjacent cuff material. Test them independently.
      if (mode === 'blackout' && highlight(574, 574, 50, 46) < 40) throw Error('Dark ammo display')
      // From the lower Ravager camera the same two surfaces project higher
      // on screen. The Vanguard rectangles would cover legs and deck here.
      return {
        // The crest and inside jaw occupy a narrow strip. The space
        // between the outside mandibles shows the lit wall behind them.
        head: highlight(446, player.t ? 188 : 318, 35, 85),
        armor: highlight(749, player.t ? 170 : 290, 100, 102),
        // This strip stays clear of both the raised claw and the left sleeve.
        floor: highlight(251, 502, 140, 146),
        ...(player.t
          ? { claw: highlight(12, 458, 161, 109) }
          : {
              cuff: highlight(655, 615, 46, 88),
              kit: highlight(795, 479, 235, 165),
            }),
      }
    }
  })
  const readings = {}
  for (const mode of ['blackout', 'lantern', 'drill', 'brood']) {
    readings[mode] = await page.evaluate((mode) => window.sampleRoom(mode), mode)
    assert.deepEqual(errors, [])
    if (capture) await page.screenshot({ path: capture + '/' + mode + '.png' })
    if (mode === 'drill') {
      const coverage = await page.evaluate(() => window.visorCoverage())
      console.log('Visor coverage', coverage)
      assert.ok(coverage.direct > 0.55 && coverage.direct < 0.94)
      assert.ok(coverage.side > 0.45 && coverage.side < 0.94)
      assert.ok(coverage.draining > 0.02 && coverage.draining < coverage.direct * 0.75)
      assert.equal(coverage.clear, 0)
    }
  }
  console.table(readings)
  const { blackout, lantern, drill, brood } = readings
  assert.ok(Math.max(...Object.values(blackout)) < 18, 'No luminous armor or hands in a blackout')
  assert.ok(lantern.head > 50 && lantern.armor > 50 && lantern.floor < 20, 'Beam reveals both bodies locally')
  assert.ok(drill.floor > 65 && brood.floor > 65, 'Power picks out the deck')
  for (const { floor, ...sample } of [drill, brood]) {
    for (const [material, brightness] of Object.entries(sample)) {
      assert.ok(brightness > floor * 0.32 && brightness < floor * 1.48, material + ' under Drill light')
    }
  }
} finally {
  await browser.close()
  server.close()
}
