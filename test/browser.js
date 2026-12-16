// Real mouse events are important here. Dispatching synthetic pointerdown
// events misses Chromium's single-pointer, multiple-button behaviour.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { start } from '../server/index.js'
import { charge } from '../public/scouting.js'
import { canBuild } from '../public/world.js'
import { Game } from '../server/game.js'
import { cues } from '../public/sound/cues.js'
let game
class Match extends Game {
  constructor(...options) {
    super(...options)
    game = this
  }
  fortify(p, yaw) {
    // Passive income continues while Chromium prepares the placement preview.
    const before = p.lumen
    const error = super.fortify(p, yaw)
    if (!error) this.coverCost = before - p.lumen
    return error
  }
}
const capture = process.env.CAPTURE_DIR
if (capture) await mkdir(capture, { recursive: true })
const accelerated = process.env.WEBGL_TEST_GPU === '1'
const browser = await chromium.launch({
  headless: accelerated || !process.env.DISPLAY,
  channel: 'chromium',
  args: [
    ...(process.env.DISPLAY && process.platform === 'linux' ? ['--ozone-platform=x11'] : []),
    ...(accelerated
      ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl']
      : ['--enable-unsafe-swiftshader']),
    '--disable-background-timer-throttling',
    '--mute-audio',
  ],
})
const server = start(0, '127.0.0.1', Match)
await once(server, 'listening')
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  page.setDefaultTimeout(60000)
  const errors = []
  let input
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  let connections = 0
  page.on('websocket', (ws) => {
    connections++
    ws.on('framesent', ({ payload }) => {
      const m = JSON.parse(payload)
      if (m.type === 'input') input = m
    })
  })
  async function until(check) {
    const end = Date.now() + 25000
    while (!check()) {
      assert.deepEqual(errors, [])
      if (Date.now() > end) throw Error('Timed out waiting for ' + check)
      await wait(12)
    }
  }
  async function frame(name) {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    if (capture) await page.screenshot({ path: capture + '/' + name + '.png' })
  }
  await page.addInitScript(() => {
    localStorage.setItem('hollow-sun', JSON.stringify({ quality: 0.8 }))
    // Mute the device, but still exercise decoding and sample selection in Web Audio.
    const start = AudioBufferSourceNode.prototype.start
    // The game draws prompts directly into a canvas. Wait for the
    // interaction a player can see before using the contextual key.
    const text = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (label, ...args) {
      if (this.canvas.id === 'hud' && String(label).includes('HOLD E TO')) window.hasWorkPrompt = true
      if (this.canvas.id === 'hud' && String(label).includes('PURGE INFESTATION')) window.hasPurge = true
      return text.call(this, label, ...args)
    }
    window.starts = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args)
      window.starts.push([this.loop, this.buffer.numberOfChannels, args[1]])
      return result
    }
  })
  await page.goto('http://127.0.0.1:' + server.address().port)
  if (accelerated) {
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    })
    console.log('WebGL 2 renderer', renderer)
    assert.doesNotMatch(renderer, /swiftshader|llvmpipe|software/i)
  }
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'browse')
  await page.keyboard.press('ArrowUp')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'quick')
  await page.click('#browse')
  await page.click('#create')
  await page.uncheck('#bots')
  await page.uncheck('#readyCheck')
  await page.click('#continue')
  await page.click('#teams button:nth-child(2)')
  assert.equal(await page.locator('#suits,#utilities').count(), 0)
  assert.match(await page.locator('#brief').textContent(), /Vesper/)
  await page.mouse.move(55, 240)
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished.catch(() => {})),
    ),
  )
  assert.ok(
    await page.locator('#panel').evaluate((el) => el.scrollHeight <= el.clientHeight),
    'Deploy fits at 1152 × 648',
  )
  await frame('equipment')
  await page.click('#join')
  await page.waitForSelector('#battle:visible')
  const p = game.players.find((p) => !p.bot)
  assert.deepEqual([p.k, p.u, p.lumen], [0, 0, 4])
  await page.keyboard.press('e')
  await page.click('#suits button:nth-child(2)')
  await page.click('#utilities button:nth-child(3)')
  assert.equal(await page.locator('#equip').isDisabled(), true)
  assert.match(await page.locator('#equip').textContent(), /30/)
  p.lumen = 34
  await page.waitForSelector('#equip:enabled')
  await frame('refit')
  await page.click('#equip')
  await until(() => p.k === 1 && p.u === 2)
  assert.deepEqual([p.paid, p.lumen], [30, 4])
  console.log('Passed free starter, shortfall and paid two-slot refit')
  await frame('paid')
  const locked = await page.evaluate(() => document.pointerLockElement?.id === 'hud')
  if (process.env.CHECK_POINTER_LOCK) assert.ok(locked, 'Expected a locked field cursor')
  if (locked) {
    const magazine = p.ammo
    await page.evaluate(() => document.exitPointerLock())
    await page.waitForFunction(() => !document.pointerLockElement)
    await page.mouse.down()
    await page.waitForFunction(() => document.pointerLockElement?.id === 'hud')
    await frame('capture')
    await page.mouse.up()
    assert.equal(p.ammo, magazine, 'Capturing the cursor must not spend ammunition')
    assert.ok(!input.fire, 'Capture sends no attack input')
    const pitch = p.pitch,
      yaw = p.yaw
    await page.evaluate(() => {
      const canvas = document.querySelector('#hud')
      for (const [movementX, movementY] of [
        [2, 0],
        [4, 610],
        [2, 1],
      ]) {
        canvas.dispatchEvent(
          new PointerEvent('pointermove', { pointerType: 'mouse', pointerId: 1, movementX, movementY }),
        )
      }
    })
    await until(() => p.yaw > yaw + 0.015)
    assert(Math.abs(p.pitch - pitch) < 0.01, 'A single bad sample must not jerk the view')
    console.log('Passed locked mouse spike with simultaneous horizontal movement')
  }
  const cover = () => game.buildings.find((b) => b.kind === 'cover')
  await page.keyboard.press('v')
  await frame('preview')
  await page.mouse.click(572, 321)
  await until(() => cover())
  assert.equal(game.coverCost, 4)
  // On software WebGL the server may finish a build before Chromium
  // returns from the click. Damage it so E still has work to do.
  game.damage(cover(), 32)
  await page.waitForFunction(() => window.hasWorkPrompt)
  await frame('construction')
  await page.keyboard.down('e')
  assert.equal(await page.locator('#overlay').isVisible(), false, 'Hold E must stay in the field')
  await until(() => input.work)
  await until(() => !cover().build && cover().hp === cover().max)
  await page.keyboard.up('e')
  await page.keyboard.press('f')
  await until(() => p.vision)
  assert.doesNotMatch(await page.locator('#toast').textContent(), /flashlight/i)
  await frame('fort')
  await page.keyboard.down('Shift')
  await until(() => p.input.sneak && !p.input.sprint)
  await page.keyboard.down('x')
  await until(() => p.crouch === 1 && !p.walking)
  await page.keyboard.up('Shift')
  await frame('crouch')
  await page.keyboard.up('x')
  await until(() => p.crouch === 0 && !p.input.sneak && p.input.sprint)
  await page.mouse.down({ button: 'right' })
  await until(() => p.input.aim)
  await frame('sights')
  await page.mouse.down({ button: 'left' })
  await until(() => p.input.aim && p.ammo < 8)
  await page.mouse.up({ button: 'left' })
  await until(() => input.aim && !input.fire)
  await page.mouse.up({ button: 'right' })
  await until(() => !input.aim && !input.fire)
  await page.keyboard.press('r')
  await until(() => p.ammo === 8)
  await page.mouse.down({ button: 'left' })
  await page.mouse.down({ button: 'right' })
  await until(() => input.aim && input.fire)
  await page.mouse.up({ button: 'right' })
  await until(() => input.fire && !input.aim && p.ammo <= 6)
  await page.mouse.up({ button: 'left' })
  await until(() => !input.fire && !input.aim)
  await page.keyboard.press('r')
  await until(() => p.ammo === 8)
  const point = game.points[1]
  Object.assign(point, { owner: 1, value: 1 })
  game.teams[1].funds = 100
  assert.equal(game.action(1, 'tap', point), undefined)
  const root = game.buildings.find((b) => b.site === point.id)
  Object.assign(root, { build: 0, h: root.fullHeight, hp: root.max })
  Object.assign(p, { x: -3, y: 0, z: 0, ground: true })
  await page.waitForFunction(() => window.hasPurge)
  await page.keyboard.down('e')
  await until(() => p.purge > 0.15)
  await frame('purging')
  await until(() => charge(game.map, p) > -0.01)
  await page.keyboard.up('e')
  await frame('cleared')
  console.log('Passed field purge with a live enemy Root')
  // Use an actual Spitter projectile and the private WebSocket update,
  // including when its owner is outside the team's chart.
  const spitter = game.add(1, 'Bile')
  const range = 5.5
  Object.assign(spitter, {
    k: 2,
    safe: 0,
    ammo: 8,
    x: p.x + Math.sin(p.yaw) * range,
    z: p.z - Math.cos(p.yaw) * range,
    yaw: p.yaw + Math.PI,
    pitch: 0.143,
    y: 0,
  })
  p.safe = 0
  await frame('visor-clear')
  game.fire(spitter)
  await until(() => p.visor)
  await wait(245)
  await frame('visor-hit')
  await wait(680)
  await frame('visor-slide')
  await until(() => game.time - p.visor[0] > 2.4)
  await frame('visor-clean')
  game.remove(spitter)
  console.log('Passed live Spitter visor impact and drainage')
  await page.keyboard.press('g')
  await page.waitForSelector('#comm:visible')
  await until(() => game.teams[0].commander === p.id)
  await page.keyboard.press('t')
  await page.waitForSelector('#treasury')
  assert.equal(await page.locator('[data-project]').count(), 11)
  assert.match(await page.locator('[data-project=tracking]').textContent(), /Afterimage/)
  await page.waitForSelector('#toast', { state: 'hidden' })
  await frame('research')
  assert.equal(connections, 1, 'The Vanguard must stay on the initial connection')
  assert.ok(
    await page.locator('#panel').evaluate((el) => el.scrollHeight <= el.clientHeight),
    'Research fits at 1152 × 648',
  )
  await page.click('#backLab')
  await page.keyboard.press('g')
  await page.waitForSelector('#comm', { state: 'hidden' })
  await page.keyboard.press('Escape')
  await page.click('#exit')
  await page.waitForSelector('#menu:visible')
  const starts = await page.evaluate(() => window.starts)
  assert.equal(starts.filter(([loop, channels]) => loop && channels === 2).length, 5)
  for (const cue of ['report1', 'draw', 'lock'])
    assert(
      starts.some(([loop, channels, offset]) => !loop && channels === 1 && offset === cues[cue][0]),
      cue,
    )
  console.log('Passed stereo ambience and music, live reports and reload audio')
  console.log(
    'Passed field cover, crouch, flashlight, both mouse chords, aimed fire, reloading, command and exit',
  )
  const rigs = await page.evaluate(async () => {
    const { groundAt } = await import('/layout.js')
    const { Appendages } = await import('/appendages.js')
    const { brood } = await import('/world.js')
    const { armor, pose } = await import('/beasts.js')
    const T = await import('/three/build/three.module.min.js')
    const { primary } = await import('/armory.js')
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
    for (const k of [0, 1, 2, 4]) {
      const kit = primary(material, k)
      const ray = new T.Raycaster(new T.Vector3(0, kit.sight, 390), new T.Vector3(0, 0, -1))
      if (ray.intersectObjects([kit.case, kit.slide, kit.mag], false).length)
        throw Error('Blocked sight line on loadout ' + k)
      for (const part of [kit.case, kit.slide, kit.mag, kit.tab]) part.geometry.dispose()
    }
    material.dispose()
    const answer = []
    for (let k = 0; k < 6; k++) {
      const actor = armor(k === 5 ? 0 : 1, k === 5 ? 0 : k),
        q = {
          t: k === 5 ? 0 : 1,
          id: 8,
          k: k === 5 ? 0 : k,
          yaw: 0,
          pitch: 0,
          hp: 100,
          ground: true,
          walk: 0,
        }
      const bones = actor.userData.rig.bones
      const stats = { k, maxTurn: 0 }
      if (k === 0) {
        const hands = new Appendages({})
        for (const side of [true, false]) {
          const phase = 0.218
          actor.userData.side = side
          pose(actor, q, 0, phase, 1 / 30)
          const claw = actor.userData.action.clawr1 ? 'clawr1' : 'clawl1'
          const x = actor.userData.parts[claw].userData.rest.x
          hands.attack((side ? 1 : -1) * brood[k].delay * (1 - phase), k)
          hands.update({ fov: 59, aspect: 16 / 9 }, q, 1 / 30, 0, 1, 0, actor.userData)
          const moving = hands.arms.filter((arm) => Math.abs(arm.model.rotation.z) > 0.2)
          if (moving.length !== 1 || moving[0].direction * x >= 0)
            throw Error('First person claw disagrees with ' + claw)
        }
        hands.dispose()
      }
      const mesh = actor.children[0],
        v = new T.Vector3()
      if (!q.t) {
        const castings = new Set()
        for (let i = 0; i < 5; i++) {
          pose(actor, { ...q, k: i, u: i, reload: 1 }, 0, 0, 1 / 60)
          const gun = actor.userData.fittings.getObjectByName('primary')
          if (actor.children[0] !== mesh || gun.children.length !== 4) throw Error('Bad Vanguard refit ' + i)
          castings.add(gun.children[0].geometry)
        }
        if (castings.size !== 5) throw Error('Expected five distinct primary meshes')
      }
      for (const hz of [30, 60, 144]) {
        let last = null
        for (let j = 0; j < hz * 5; j++) {
          const t = j / hz
          q.crouch = Math.max(0, Math.min(1, (t - 2.9) * 5, (4.1 - t) * 5))
          q.ground = !(t > 2 && t < 2.52)
          q.flight = k === 3 && !q.ground
          q.walk = t < 0.25 || t > 4.3 ? 0 : q.crouch ? 1.7 : 5.4
          q.vx = q.walk * Math.sin(t * 3.1)
          q.vz = q.walk * Math.cos(t * 3.1)
          q.dash = t > 1.1 && t < 1.46
          q.pitch = 0.15 * Math.sin(t * 5)
          const swing = q.t ? t / brood[k].delay : 0
          actor.userData.side = Math.floor(swing) % 2 === 1
          pose(actor, q, t, swing % 1, 1 / hz)
          actor.updateMatrixWorld(true)
          for (const [i, bone] of bones.entries()) {
            if (!bone.matrixWorld.elements.every(Number.isFinite))
              throw Error('Bad matrix at ' + k + ' ' + bone.name)
            if (last && t > 0.22) {
              const delta = bone.quaternion.angleTo(last[i]) * hz
              if (delta > stats.maxTurn) {
                stats.maxTurn = delta
                stats.bone = bone.name
                stats.time = t
              }
            }
          }
          last = bones.map((b) => b.quaternion.clone())
          if (j === hz * 3.5 && hz === 60) {
            let min = Infinity,
              max = -Infinity
            for (let idx = 0; idx < mesh.geometry.attributes.position.count; idx += 4) {
              mesh.getVertexPosition(idx, v)
              min = Math.min(min, v.y)
              max = Math.max(max, v.y)
            }
            stats.low = [min, max]
          }
        }
      }
      // Test both sides and oblique approaches on the steepest station
      // grade. Measure settled pads after IK, not just the target curve.
      if (k !== 3) {
        const deck = { bridges: [{ x: 0, z: 0, w: 22, d: 6, h: 3.2, run: 10 }] }
        const root = actor.position.set(-5, 1.92, 0)
        Object.assign(q, { x: root.x, y: root.y, z: root.z, walk: 0, crouch: 0, pitch: 0, ground: true })
        stats.padError = 0
        for (let n = 0; n < 16; n++) {
          q.yaw = (n * Math.PI) / 8
          actor.rotation.y = actor.userData.yaw = -q.yaw
          for (let j = 0; j < 60; j++) pose(actor, q, j / 60, 0, 1 / 60, deck)
          actor.updateMatrixWorld(true)
          for (const ankle of bones.filter((b) => /^(front|rear)[lr]2$/.test(b.name))) {
            ankle.getWorldPosition(v)
            const error = v.y - groundAt(deck, v.x, v.z) - ankle.userData.rest.y
            stats.padError = Math.max(stats.padError, Math.abs(error))
          }
        }
      }
      answer.push(stats)
    }
    return answer
  })
  assert.equal(rigs.length, 6)
  for (const rig of rigs) {
    // A snapped joint or a pennant hanging through the floor should fail.
    if (rig.k !== 3) assert(rig.padError < 0.035, JSON.stringify(rig))
    assert(rig.maxTurn < 31, JSON.stringify(rig))
    assert(rig.low[0] > -0.18 && rig.low[1] > 0.4, JSON.stringify(rig))
  }
  assert.deepEqual(errors, [])
  console.log('Passed six animated skeletons at 30, 60 and 144 Hz')
  await page.click('#browse')
  await page.click('#create')
  await page.uncheck('#bots')
  await page.uncheck('#readyCheck')
  await page.click('#continue')
  await page.click('#teams button:nth-child(3)')
  assert.match(await page.locator('#brief').textContent(), /Skitter/)
  await page.click('#join')
  await page.waitForSelector('#battle:visible')
  const brood = game.players.find((q) => !q.bot)
  assert.deepEqual([brood.t, brood.k, brood.lumen], [1, 0, 4])
  await page.keyboard.press('l')
  await page.click('#suits button:nth-child(3)')
  assert.equal(await page.locator('#equip').isDisabled(), true)
  brood.lumen = 16
  await page.waitForSelector('#equip:enabled')
  await frame('evolution')
  await page.click('#equip')
  await until(() => brood.morph > 0)
  assert.deepEqual([brood.k, brood.form, brood.safe, brood.lumen], [0, 2, 0, 4])
  await until(() => brood.k === 2)
  await frame('spitter')
  await page.keyboard.press('g')
  await page.waitForSelector('#comm:visible')
  game.teams[1].funds = 120
  await page.click('[data-kind=runner]')
  await page.waitForSelector('[data-kind=runner].chosen')
  const scale = 452 / (game.map.d * 2 + 5)
  const base = game.cores[1]
  let installed = false
  for (let i = 0; i < 32; i++) {
    const x = Math.round((base.x + 8.8 * Math.cos(i * 0.2)) * scale)
    const z = Math.round((base.z + 8.8 * Math.sin(i * 0.2)) * scale)
    if (canBuild(game.map, game.points, game.buildings, 1, 'runner', { x: x / scale, z: z / scale })) continue
    await page.mouse.click(576 + x, 324 + z)
    installed = true
    break
  }
  assert(installed)
  await until(() => game.buildings.some((b) => b.kind === 'runner'))
  await frame('runner-order')
  await until(() => game.buildings.some((b) => b.kind === 'runner' && !b.build && !b.offline))
  console.log('Passed live Brood commander placement and cyst maturation')
  assert.equal(connections, 2, 'Exactly one connection for each voluntary deployment')
  assert.deepEqual(errors, [])
  console.log('Passed free Skitter, growth payment, exposed evolution and Spitter hatch')
  await page.keyboard.press('Escape')
  await page.click('#exit')
  await page.click('#browse')
  await page.click('#create')
  await page.uncheck('#readyCheck')
  await page.check('#sideSwap')
  assert((await page.isChecked('#readyCheck')) && (await page.isDisabled('#readyCheck')))
  await page.uncheck('#sideSwap')
  assert(!(await page.isChecked('#readyCheck')))
  await page.check('#sideSwap')
  await frame('side-swap-setup')
  await page.click('#continue')
  await page.click('#join')
  await page.waitForSelector('#staging:visible')
  assert(game.sideSwap)
  assert(await page.isHidden('#lastReport'))
  await page.keyboard.press('KeyG')
  assert.equal(await page.locator('#manifest li').count(), 10)
  assert.equal(game.teams[0].commander, 0)
  await page.click('#readyUp')
  await page.waitForFunction(() => document.querySelector('#readiness').textContent.includes('Deployment in'))
  await page.click('#readyUp')
  await page.waitForFunction(() => document.querySelector('#readiness').textContent.includes('0 / 1'))
  await frame('ready-room')
  assert.equal(game.time, 0)
  await page.click('#readyUp')
  await page.waitForSelector('#staging', { state: 'hidden' })
  await until(() => game.time > 0 && game.players.length === 10)
  await page.keyboard.press('h')
  await page.waitForFunction(() => document.querySelector('#chat').textContent.includes('Need backup'))
  await page.waitForFunction(() => document.querySelector('#chat').textContent.includes('Copy,'))
  const startBays = game.opening
  const human = game.players.find((q) => !q.bot)
  assert.equal(human.t, 0)
  game.damage(game.cores[1], 1e6)
  await page.waitForSelector('#result button:visible')
  await frame('first-round')
  assert.equal(await page.textContent('#result h2'), 'Victory')
  game.end.reset = game.time + 0.03
  await page.waitForSelector('#staging:visible')
  assert.equal(game.opening, startBays)
  assert.equal(human.t, 1)
  assert.match(await page.textContent('#stageTitle'), /Brood/)
  await frame('swap-lobby')
  await page.click('#lastReport')
  assert.equal(await page.locator('.compare tbody tr:first-child td').count(), 2)
  await page.click('#dismissReport')
  await page.click('#readyUp')
  await page.waitForSelector('#staging', { state: 'hidden' })
  await page.keyboard.press('KeyG')
  await page.waitForSelector('[data-kind="runner"]:visible')
  assert.equal(game.teams[1].commander, human.id)
  game.damage(game.cores[1], 1e6)
  await page.waitForSelector('#result button:visible')
  assert.equal(await page.textContent('#result h2'), 'Defeat')
  assert.equal(await page.textContent('.seriesScore b'), '1 – 1')
  await page.click('#result button')
  assert.equal(await page.locator('.compare tbody tr:first-child td').count(), 4)
  await page.waitForFunction(() => !document.querySelector('#panel').getAnimations().length)
  assert(await page.locator('#panel').evaluate((p) => p.scrollHeight <= p.clientHeight + 1))
  await frame('swap-report')
  const download = page.waitForEvent('download')
  await page.click('#exportReport')
  const saved = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.deepEqual(saved.reports, game.end.reports)
  assert.equal(saved.firstSide, 0)
  assert(!JSON.stringify(saved).includes(human.name))
  await page.click('#dismissReport')
  game.end.reset = game.time + 0.03
  await page.waitForSelector('#staging:visible')
  assert.notEqual(game.opening, startBays)
  assert.equal(human.t, 0)
  await page.click('#lastReport')
  assert.match(await page.textContent('.report .orbit h3'), /1 – 1/)
  assert.equal(await page.locator('[data-kind="runner"]').count(), 0)
  console.log('Passed paired lobby, swapped command controls, two-round comparison and JSON download')
  assert.equal(connections, 3)
  assert.deepEqual(errors, [])
  console.log('Passed private ready check, cancel and synchronized launch with AI')
  // Serve another player from a different process address. They should
  // play, rejoin and invite on the chosen host, keeping their local profile.
  const other = start(0, '127.0.0.1')
  await once(other, 'listening')
  const guest = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  try {
    const address = '127.0.0.1:' + server.address().port
    const code = (await page.textContent('#shareRoom')).split(' ')[0]
    const invite = 'http://' + address + '/?room=' + code
    await page.click('#dismissReport')
    guest.on('pageerror', (e) => errors.push(e.message))
    await guest.addInitScript(() => {
      localStorage.setItem('hollow-sun', JSON.stringify({ name: 'LanGuest' }))
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: (text) => (window.copied = text) },
      })
    })
    await guest.goto('http://127.0.0.1:' + other.address().port)
    await guest.click('#browse')
    await guest.click('#direct')
    await guest.fill('#address', address)
    await guest.fill('#roomCode', 'ABCDEF' === code ? 'BCDEFG' : 'ABCDEF')
    await guest.press('#roomCode', 'Enter')
    await guest.waitForSelector('#connectionStatus.failure')
    assert.match(await guest.textContent('#connectionStatus'), /Room unavailable/)
    await guest.fill('#roomCode', code.toLowerCase())
    await guest.click('#connect')
    await guest.waitForSelector('#join')
    assert((await guest.textContent('#panel')).includes(address))
    assert.equal(game.players.filter((p) => !p.bot).length, 1)
    const sockets = []
    server.on('upgrade', (_, socket) => sockets.push(socket))
    await guest.click('#join')
    await guest.waitForSelector('#staging:visible', { timeout: 60000 })
    await page.getByText('LanGuest', { exact: true }).waitFor()
    const seat = game.players.find((p) => p.name === 'LanGuest')
    assert.equal(seat.t, 1)
    await guest.click('#shareRoom')
    assert.equal(await guest.evaluate(() => window.copied), invite)
    sockets[0].destroy()
    await until(() => sockets.length === 2 && !seat.detached)
    assert(game.players.includes(seat))
    await guest.click('#readyUp')
    await page.click('#readyUp')
    await Promise.all([guest, page].map((tab) => tab.waitForSelector('#staging', { state: 'hidden' })))
    assert.equal(game.players.filter((p) => !p.bot).length, 2)
    assert.deepEqual(errors, [])
    console.log(
      'Passed direct IP, private lookup, shared lobby, invite target, reconnect and two-browser launch',
    )
  } finally {
    await guest.close()
    other.close()
  }
} finally {
  await browser.close()
  server.close()
}
