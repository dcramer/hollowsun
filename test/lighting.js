// Render controlled match states with the shipping simulation and camera.
// SEQUENCE=1 also exports a 24 fps lighting sequence, suitable for ffmpeg.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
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
    const T = await import('/three/build/three.module.min.js')
    const { kits, capacity } = await import('/world.js')
    const { constrainLight } = await import('/lamp.js')
    const p = {
      id: 1,
      x: -2.25,
      z: -10.48,
      y: 0,
      t: 0,
      k: 0,
      u: 0,
      yaw: Math.PI,
      pitch: -0.105,
      ammo: 30,
      reserve: 120,
      hp: 125,
      max: 125,
      ground: true,
      walk: 0,
      safe: 0,
      stalk: 0,
      cd: 0,
      crouch: 0,
    }
    const mate = { ...p, id: 2, x: -3.13, z: -6.84, yaw: 0.45, pitch: 0, k: 1 }
    const prey = { ...p, id: 3, x: -1.15, z: -6.66, yaw: -0.39, pitch: 0, k: 1, t: 1, hp: 205 }
    const state = { players: [p, prey, mate], buildings: [], points: v.map.points, effects: [], time: 1 }
    const power = (blackout = false, drill = false) =>
      energize(v.map, [0, drill ? 2 : 0, 0, 0, 0], [0, blackout ? 1 : 0, 0, 0, 0])
    const light = v.scene.userData.light.uniforms
    const draw = (aim = false, dt = 1 / 60, shake = false, fov = 57) => {
      v.draw(state, p, false, { quality: 1, fov, shake }, dt, state.time, aim)
      if (v.renderer.getContext().isContextLost()) throw Error('Lost the WebGL context')
    }
    const check = (ok, message) => {
      if (!ok) throw Error(message)
    }
    const unit = new T.Vector3(0, 0, -1)
    const verify = () => {
      power(true)
      v.camera.fov = 57
      const origin = new T.Vector3()
      const tip = new T.Vector3()
      const pin = new T.Vector3()
      const axis = new T.Vector3()
      const caseAt = new T.Vector3()
      const ad = new T.Vector3()
      for (let k = 0; k < 5; k++) {
        Object.assign(p, { k, vision: true, ammo: kits[k].mag, reserve: kits[k].reserve })
        Object.assign(mate, { k, vision: true })
        draw()
        v.hands.drawTime = 2
        draw()
        const item = v.hands.item
        check(v.hands.cuffVisible, 'Cropped wrist at rest ' + k)
        const actor = v.actors.get(mate.id)
        const lamp = actor.userData.lamp
        check(item.lamp.visible && lamp.visible && item.lamp.parent === item.case, 'Fitted lights missing')
        check(item.lamp.position.equals(lamp.position), 'Mismatched sockets')
        check(lamp.getWorldPosition(pin).distanceTo(light.carried.value[0]) < 1e-4, 'Remote position')
        check(
          unit.clone().transformDirection(lamp.matrixWorld).distanceTo(light.heading.value[0]) < 1e-5,
          'Remote direction',
        )
        check(light.lightCount.value === 1 && light.sightMode.value === 1, 'Active beams')
        check(
          light.handDepth.value && v.optics.u.hasSpill.value && v.optics.u.hasPlane.value,
          'Missing HDR pass',
        )
        const project = () => {
          item.lamp.getWorldPosition(tip).project(v.hands.camera)
          ad.copy(light.lampOrigin.value).project(v.camera)
          check(Math.hypot(tip.x - ad.x, tip.y - ad.y) < 0.0002, 'Lamp projection ' + k)
          origin.copy(light.lampOrigin.value).addScaledVector(light.lampAxis.value, 3)
          origin.applyMatrix4(light.handView.value)
          check(Math.hypot(origin.x - 0.5, origin.y - 0.5) < 0.0002, 'Beam and shadow are out of alignment')
        }
        project()
        axis.copy(light.lampAxis.value)
        caseAt.copy(light.lampOrigin.value)
        v.hands.focus = 1
        draw(true)
        if (k === 3) check(!v.hands.cuffVisible, 'Missing ammo fallback in the scope')
        project()
        check(caseAt.distanceTo(light.lampOrigin.value) > 0.045, 'Aim did not move the lamp')
        p.reload = kits[k].reload / 2
        p.ammo = 1
        v.hands.focus = 0
        draw()
        project()
        check(axis.angleTo(light.lampAxis.value) > 0.14, 'Frozen reload beam')
        const u = v.hands.material.uniforms
        check(Math.abs(u.load.value - 0.5) < 0.002 && u.charge.value === 1 / capacity(p), 'Magazine state')
        p.gear = 'capacitor'
        p.reload *= 0.65
        draw()
        check(Math.abs(u.load.value - 0.5) < 0.002 && u.charge.value === 1 / capacity(p), 'Ammo rig')
        delete p.gear
        p.vision = mate.vision = false
        p.reload = 0
        draw()
        check(
          !lamp.visible &&
            !item.lamp.visible &&
            !light.lightCount.value &&
            !light.sightMode.value &&
            !v.optics.u.hasSpill.value,
          'Stale light or bounce',
        )
        p.input = { sprint: true, f: 1 }
        p.walk = 5.7
        v.hands.run = 1
        draw()
        check(!v.hands.cuffVisible, 'Missing ammo fallback when running ' + k)
        delete p.input
        p.walk = 0
        v.hands.run = 0
      }
      origin.set(0, 1, 0)
      tip.set(0, 1, -0.76)
      constrainLight(
        { solids: [], vents: [], bridges: [], sites: [], forts: [{ x: 0, h: 2, w: 2, d: 0.1, z: -0.5 }] },
        origin,
        tip,
      )
      check(tip.z > -0.36 && tip.z < 0, 'Lamp leaked through cover')
      console.log(
        'Five loadouts, mounted lamps, wall restraint, projection, ADS, reload, depth, reflection, indirect light and power off passed',
      )
    }
    verify()
    let cut
    window.shot = (t, still = false) => {
      const chapter = t < 4 ? 0 : t < 8 ? 1 : 2
      const change = chapter !== cut || still
      cut = chapter
      const u = t - chapter * 4
      const ease = (a, b) => T.MathUtils.smoothstep(u, a, b)
      const dt = 1 / 24
      const aim = chapter === 2 && u >= 2.3 && u < 3.7
      const fov = chapter === 2 ? 59 : 72
      if (change) {
        power(chapter === 2)
        Object.assign(p, { k: 0, ammo: 30, reserve: 120, reload: 0, vision: false })
        v.camera.fov = fov
        v.hands.focus = 0
        state.players = chapter === 2 ? [p, prey, mate] : [p]
      }
      if (chapter === 0) {
        state.time = 41.03 + u
        Object.assign(p, {
          x: -60.47,
          z: -25.48,
          yaw: 3.25 - 0.43 * ease(0, 2) + 0.33 * ease(2.17, 4),
          pitch: 0.05 + 0.117 * ease(0.31, 1.6),
          vision: u >= 0.57,
        })
      } else if (chapter === 1) {
        state.time = 28.19 + u
        Object.assign(p, {
          x: -0.63,
          z: -33.65,
          yaw: -1.36 - 0.32 * ease(0, 4),
          pitch: -0.127 + 0.405 * ease(0, 3.75),
          vision: false,
        })
      } else {
        state.time = 53 + u
        power(u < 5.61, u >= 5.61)
        const reloading = u >= 3.83 && u < 5.58
        Object.assign(p, {
          x: -2.25,
          z: -10.48,
          pitch: -0.302 + 0.163 * ease(0, 2.4) - 0.132 * ease(5.61, 7.95),
          yaw: 3.229 - 0.387 * ease(0.74, 2.37) + 0.26 * ease(3.67, 5.84),
          vision: u >= 1.45 && u < 6.12,
          ammo: u >= 5.58 ? 30 : 4,
          reserve: u >= 5.58 ? 67 : 93,
          reload: reloading ? 5.58 - u : 0,
        })
        Object.assign(mate, {
          k: 0,
          vision: u < 2.23 || u > 6.47,
          yaw: 1.397 - 1.26 * ease(0.07, 1.77) + 0.38 * ease(2.46, 4.14),
          pitch: -0.56 + 0.537 * ease(0.43, 1.76) - 0.27 * ease(2.34, 5.19),
        })
      }
      if (change) {
        for (let i = 0; i < 6; i++) draw(aim, 0.032, true, fov)
        v.hands.drawTime = 2
        if (still && aim) v.hands.focus = 1
        v.camera.fov = fov * (aim ? 0.72 : 1)
      }
      draw(aim, dt, true, fov)
      if (chapter === 0 && u > 1.53 && u < 2)
        check(
          light.jets.value.some((j) => j.x === -58.86 && j.w > 0),
          'Pressure missing',
        )
      // Exporting frames intentionally takes longer than interactive play.
      v.slowFrames = 0
      return canvas.toDataURL(still ? 'image/png' : 'image/jpeg', 0.975)
    }
    window.timing = async () => {
      const samples = []
      let last = performance.now()
      for (let i = 0; i < 210; i++) {
        await new Promise(requestAnimationFrame)
        state.time += 1 / 60
        draw(false, 1 / 60, true, 62)
        const now = performance.now()
        if (i >= 30) samples.push(now - last)
        last = now
      }
      samples.sort((a, b) => a - b)
      return {
        frames: samples.length,
        width: canvas.width,
        height: canvas.height,
        median: samples[90],
        p95: samples[171],
      }
    }
  })
  const capture = async (name, t, still) => {
    const url = await page.evaluate(([t, still]) => window.shot(t, still), [t, still])
    assert.deepEqual(errors, [])
    await writeFile(
      join(directory, name + (still ? '.png' : '.jpg')),
      Buffer.from(url.split(',')[1], 'base64'),
    )
  }
  console.log('Five pairs of lamps passed pose, reload, shadow, reflection and blackout checks')
  for (const [name, t] of Object.entries({
    pressure: 1.91,
    cold: 6.01,
    remote: 9.17,
    cuff: 10.13,
    scope: 11,
    reload: 12.55,
    mirror: 15.65,
    sweep: 9.55,
  }))
    await capture(name, t, true)
  console.log('Two lamps and three players in Fusion', await page.evaluate(() => window.timing()))
  if (movie)
    for (let i = 0; i < 384; i++) {
      await capture(String(i).padStart(4, '0'), i / 24, false)
      if (i % 96 === 0) console.log('Frame', i)
    }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.close()
}
