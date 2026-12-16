// Reproducible camera cuts for material review. The server and the renderer
// are the game versions. Freeze the network state and animation time.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { join } from 'node:path'
import { start } from '../server/index.js'

const capture = process.env.CAPTURE_DIR || 'captures'
await mkdir(capture, { recursive: true })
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
  const base = 'http://127.0.0.1:' + server.address().port
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  page.setDefaultTimeout(90000)
  page.on('pageerror', (e) => {
    console.log(e.stack)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.log(m.text().slice(0, 1800))
      errors.push(m.text().slice(0, 140))
    }
  })
  await page.goto(base)
  const fittings = await page.evaluate(async () => {
    const { View } = await import('/render.js'),
      { arena, openingBases, setBases, tech } = await import('/world.js'),
      { texturesReady } = await import('/assets.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#battle').hidden = false
    const v = new View(document.querySelector('#world'), arena())
    if (v.software) throw Error('The station comparison requires a hardware WebGL 2 renderer')
    const { groundAt } = await import('/layout.js')
    const { energize } = await import('/power.js')
    await Promise.all([texturesReady(), document.fonts.ready])
    // Check actual cloned placements, including the long spurs. The narrowest
    // relative clearance is at a Skitter's shoulder as it clears the sill.
    const T = await import('/three/build/three.module.min.js')
    const paths = v.map.vents.map(
      ({ x, z, w, d }) =>
        new T.Box3(
          new T.Vector3(x - w / 2 + 0.164, 3.46, z - d / 2 + 0.164),
          new T.Vector3(x + w / 2 - 0.164, 4.44, z + d / 2 - 0.164),
        ),
    )
    const counts = new Map()
    v.scene.updateMatrixWorld(true)
    v.scene.traverse((m) => {
      if (!m.name.startsWith('station:')) return
      const bounds = new T.Box3().setFromObject(m)
      if (paths.some((box) => box.intersectsBox(bounds)))
        throw Error(m.name + ' intrudes into vent ' + JSON.stringify(bounds))
      counts.set(m.name, (counts.get(m.name) || 0) + 1)
    })
    if (counts.size !== 10) throw Error('Station kit missing from game')

    const p = {
      id: 5,
      t: 0,
      x: -2.25,
      y: 0,
      z: -10.48,
      pitch: -0.105,
      yaw: Math.PI,
      k: 0,
      u: 0,
      hp: 125,
      max: 125,
      walk: 0,
      ground: true,
      crouch: 0,
      cd: 0,
      reload: 0,
      safe: 0,
      stalk: 0,
      vision: false,
      ammo: 30,
    }
    const q = { ...p, x: -1.15, z: -6.66, t: 1, id: 13, k: 1, yaw: -0.39, pitch: 0, hp: 205 }
    const a = { ...p, x: -3.13, z: -6.84, t: 0, id: 14, k: 1, yaw: 0.45, pitch: 0 }
    const state = { players: [p, q, a], buildings: [], points: v.map.points, effects: [], time: 0.405 }
    const fov = 77
    const rooms = {
      fusion: [-2.25, -10.48, Math.PI, -0.105],
      uplink: [-64.33, -21.55, -2.77, 0],
      bay: [-66.67, 38.45, -0.1, 0],
      dock: [-73, 25, 3.1, 0.102],
      cryo: [-0.63, -33.65, -1.5, 0.165],
      green: [14, 34, -1.34, 0.061],
      hall: [-67.4, -18.1, Math.PI, 0],
      sky: [-36, -55, 1.567, 0.079],
      transfer: [36, 56.8, -1.55, 0.084],
      freight: [-70, 10, 0.04, 0.393],
      medlab: [82.121, 29.26, 2.72, 0.78],
      optical: [-63.15, -21.3, -0.557, 0.688],
      cargo: [-66.6, 32.75, 1.26, 0.114],
      transit: [-37.35, -17.83, -0.21, -0.086],
      nexus: [-4, -10.35, 2.81, 0.26],
    }
    // Same field materials and torch as normal play. Isolate one rig and
    // suppress the local hands for the six optional close-up cuts.
    window.portrait = (k, utility = null) => {
      const rear = utility !== null
      const z = [-8.69, -9.58, -9.58, -9.78, -10.918, -9.39][k]
      const pitch = [-0.488, -0.245, -0.223, -0.117, 0.015, -0.206][k]
      Object.assign(p, {
        t: 0,
        k: 0,
        x: -2.07,
        y: 0,
        z,
        yaw: Math.PI,
        pitch: rear ? -0.043 : pitch,
        vision: true,
      })
      const foe = {
        ...q,
        k: k === 5 ? 0 : k,
        id: rear ? 100 + utility : 21 + k,
        u: utility ?? 0,
        x: -2.04,
        z: k === 4 ? -4.46 : -6.41,
        y: k === 3 ? 0.25 : 0,
        yaw: rear ? -2.86 : -0.51,
        t: k === 5 ? 0 : 1,
      }
      state.buildings = []
      state.players = [p, foe]
      energize(v.map, [0, 2, 0, 0, 0], [0, 0, 0, 0, 0])
      const angle = rear ? 19 : [31, 41, 37, 43, 66, 44][k]
      const hands = v.hands.render
      v.hands.render = () => {}
      const run = () => v.draw(state, p, false, { quality: 1, fov: angle, shake: false }, 0.016, 5.72, false)
      v.camera.fov = angle
      v.hands.focus = 0
      run()
      v.hands.drawTime = 2
      run()
      v.hands.render = hands
    }
    window.draw = (mode) => {
      const r = rooms[mode] ? mode : mode === 'aim' ? 'uplink' : 'fusion'
      const [x, z, yaw, pitch] = rooms[r]
      const dark = mode === 'off' || mode === 'torch'
      const powered = ['fusion', 'nexus'].includes(r) && !dark
      // Each alternate base needs its own identity for the renderer's static site cache.
      const opening = Number(['uplink', 'hall'].includes(r))
      const bases = openingBases(opening),
        c = bases[0]
      setBases(v.map, bases)
      state.buildings = [
        ...bases.map((b, i) => ({
          ...b,
          kind: 'core',
          id: 100 + 10 * opening + i,
          t: i,
          h: 6.8,
          hp: 2575,
          max: 2575,
          r: 3,
        })),
        {
          x: c.x + c.dx * 7,
          z: c.z + 6.1,
          id: 104 + 10 * opening,
          t: 0,
          kind: 'well',
          home: true,
          h: tech.well.h,
          hp: tech.well.hp,
          max: tech.well.hp,
          r: tech.well.r,
        },
      ]
      Object.assign(p, {
        x,
        y: groundAt(v.map, x, z),
        z,
        yaw,
        pitch,
        k: 0,
        vision: mode === 'torch' || mode === 'aim' || mode === 'transit',
        t: mode === 'claw' ? 1 : 0,
      })
      state.players = r === 'fusion' ? [p, q, a] : [p]
      energize(v.map, [0, powered ? 2 : 0, 0, 0, 0], [0, dark ? 1 : 0, 0, 0, 0])
      const angle = r === 'fusion' ? 57 : fov
      const run = () =>
        v.draw(state, p, false, { quality: 1, fov: angle, shake: false }, 0.016, 5.72, mode === 'aim')
      v.camera.fov = angle
      v.hands.focus = mode === 'aim' ? 1 : 0
      run()
      v.hands.drawTime = 2
      run()
      if (v.renderer.getContext().isContextLost()) throw Error('Lost WebGL context')
    }
    return Object.fromEntries(counts)
  })
  console.log('Equipment placements', fittings)
  const frames = {
    uplink: 'uplink',
    bay: 'bay',
    fusion: 'fusion',
    off: 'blackout',
    torch: 'flashlight',
    nexus: 'reactor',
    dock: 'dock',
    green: 'biosphere',
    cryo: 'coolant',
    hall: 'hall',
    sky: 'skyway',
    transfer: 'bridge',
    freight: 'freight',
    medlab: 'medlab',
    optical: 'optical',
    cargo: 'cargo',
    transit: 'transit',
    aim: 'sights',
    claw: 'brood',
  }
  for (const [cut, name] of Object.entries(frames)) {
    await page.evaluate((mode) => window.draw(mode), cut)
    await page.screenshot({ path: join(capture, name + '.png') })
    if (errors.length) throw Error(errors.join(' / '))
    console.log(name)
  }
  const cast = ['skitter', 'ravager', 'spitter', 'luna', 'behemoth', 'vanguard']
  const portraits = {}
  for (const [k, name] of cast.entries()) {
    await page.evaluate((id) => window.portrait(id), k)
    portraits[name] = (await page.screenshot({ path: join(capture, name + '.png') })).toString('base64')
    if (errors.length) throw Error(errors.join(' / '))
    console.log(name)
  }
  const utilities = await page.evaluate(async () => (await import('/world.js')).utilities.map((q) => q.skill))
  for (const [i, name] of utilities.entries()) {
    await page.evaluate((index) => window.portrait(5, index), i)
    portraits[name] = (await page.screenshot()).toString('base64')
  }
  await page.setViewportSize({ width: 2220, height: 910 })
  await page.evaluate(async () => {
    const T = await import('/three/build/three.module.min.js')
    const { armor, pose } = await import('/beasts.js')
    const { texturesReady } = await import('/assets.js')
    // Leave the hidden lobby mounted while its server status timer runs.
    document.querySelector('#battle').hidden = true
    document.body.insertAdjacentHTML(
      'beforeend',
      '<main id="plate"><header><strong>THE HOLLOW SUN</strong> &nbsp; / &nbsp; KESTREL STATION <em>FIELD REFERENCE &nbsp; / &nbsp; 1 M GRID</em></header><footer></footer></main>',
    )
    document.head.insertAdjacentHTML(
      'beforeend',
      '<style>body{display:block;background:#071017}#plate{position:absolute;inset:0;color:#fff;background:#071017}header,footer{position:absolute;left:0;right:0;z-index:10;height:97px;background:#070f17;line-height:97px}header{top:0;font:600 22px/97px monospace;color:#9eaeba;letter-spacing:4px;padding:0 48px}strong,footer span{font:700 34px/1 Cond;color:white;letter-spacing:2px}strong{border-left:22px solid #ff612b;padding-left:18px}em{float:right;font-style:normal}footer{height:112px;bottom:0;background:#070f17}footer span{position:absolute;text-align:center;transform:translateX(-50%);top:15px}footer small{display:block;font:600 22px/2 monospace;color:#ffa463}canvas{width:2220px;height:910px}</style>',
    )
    const scene = new T.Scene(),
      w = 14.6,
      h = (w * 910) / 2220,
      renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(2220, 910)
    document.querySelector('#plate').append(renderer.domElement)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    const cam = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.05, 90)
    cam.position.set(0, 4.15, 28)
    cam.lookAt(0, 1.843, 0)
    scene.background = new T.Color(0x17222e)
    const floor = new T.Mesh(
      new T.PlaneGeometry(50, 24),
      new T.MeshStandardMaterial({ color: 0x23303f, roughness: 0.82 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    floor.position.y = -0.024
    scene.add(floor)
    const wall = new T.Mesh(new T.PlaneGeometry(50, 18), new T.MeshBasicMaterial({ color: 0x182531 }))
    wall.position.z = -2.67
    scene.add(wall)
    const grid = new T.GridHelper(20, 20, 0x53616e, 0x314354)
    grid.rotation.x = Math.PI / 2
    grid.position.z = -2.65
    scene.add(grid)
    scene.add(new T.HemisphereLight(0xdcefff, 0xb6a597, 1.93))
    function light(c, x, y, z, n, sh) {
      const l = new T.DirectionalLight(c, n)
      l.position.set(x, y, z)
      if (sh) {
        l.castShadow = true
        Object.assign(l.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, far: 38 })
        l.shadow.mapSize.set(4096, 4096)
        l.shadow.normalBias = 0.009
        l.shadow.bias = -0.00019
      }
      scene.add(l)
    }
    light(0xffeee3, 4, 7, 9, 4.35, true)
    light(0x86dfff, -2, 3, -6, 3.07)
    light(0xff8545, -6, 2, 1, 2.63)
    const studio = new Set()
    for (const [k, x, y, a, title, height] of [
      [0, -6.41, 0, 0.47, 'SKITTER', '.66'],
      [2, -4.49, 0, 0.37, 'SPITTER', '1.63'],
      [5, -2.735, 0, -0.37, 'VANGUARD', '1.94'],
      [1, -1.025, 0, -0.59, 'RAVAGER', '1.60'],
      [3, 1.603, 0.92, 0.12, 'LUNA', '1.96'],
      [4, 4.907, 0, -0.32, 'BEHEMOTH', '3.54'],
    ]) {
      const t = +(k !== 5),
        g = armor(t, k === 5 ? 0 : k)
      const q = {
        id: 43,
        t,
        k: t ? k : 0,
        walk: 0,
        yaw: 0,
        pitch: 0,
        ground: true,
        crouch: 0,
        hp: 100,
        max: 100,
        u: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gear: '',
        reload: 0,
      }
      for (let j = 0; j < 13; j++) pose(g, q, 0.204 + j * 0.016, 0, 0.016)
      g.rotation.y = Math.PI + a
      g.position.set(x, y, 0)
      g.traverse((m) => {
        if (!m.isMesh) return
        m.castShadow = m.receiveShadow = true
        // Keep pigment, finish, surface relief and the game's normals. Replace
        // only the station lighting calculation with studio lamps.
        if (studio.has(m.material)) return
        studio.add(m.material)
        const compile = m.material.onBeforeCompile.bind(m.material)
        const key = m.material.customProgramCacheKey()
        m.material.customProgramCacheKey = () => key + '-studio'
        m.material.onBeforeCompile = (shader, gl) => {
          compile(shader, gl)
          shader.fragmentShader = shader.fragmentShader.replace(/outgoingLight=inShadow.*?;/, '')
          shader.uniforms.sources = { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)) }
        }
      })
      scene.add(g)
      document
        .querySelector('#plate footer')
        .insertAdjacentHTML(
          'beforeend',
          '<span style="left:' +
            100 * (x / w + 0.5) +
            '%">' +
            title +
            '<small>' +
            height +
            ' M</small></span>',
        )
    }
    await texturesReady()
    await document.fonts.ready
    renderer.render(scene, cam)
  })
  await page.screenshot({ path: join(capture, 'lineup.png') })
  if (errors.length) throw Error(errors.join(' / '))
  console.log('lineup')
  // Contact sheets of the captured game frames. Preserve the camera and
  // exposure. The separate metre grid above is the scale comparison.
  async function sheet(name, rows, h) {
    const frames = rows.flat().map(([label, width]) => [label, width, portraits[label]])
    await page.setViewportSize({ width: 1920, height: rows.length * (h + 58) })
    await page.evaluate(
      async ({ frames, h }) => {
        const plate = document.querySelector('#plate')
        plate.replaceChildren()
        plate.style.cssText = 'display:flex;flex-wrap:wrap;background:#091018;width:100%;height:100%'
        for (const [label, width, data] of frames) {
          const tile = document.createElement('section')
          tile.style.cssText =
            'flex:none;box-sizing:border-box;border-inline:2px solid #091018;width:' + width + 'px'
          const img = new Image()
          img.src = 'data:image/png;base64,' + data
          img.style.cssText = 'display:block;width:100%;object-fit:cover;height:' + h + 'px'
          const title = document.createElement('div')
          title.style.cssText =
            'text-align:center;color:#f3f5f2;font:600 28px/58px Cond;letter-spacing:3px;text-transform:uppercase'
          title.textContent = label
          tile.append(img, title)
          plate.append(tile)
        }
        await Promise.all(Array.from(plate.querySelectorAll('img'), (m) => m.decode()))
        await document.fonts.ready
      },
      { frames, h },
    )
    await page.screenshot({ path: join(capture, name + '.png') })
  }
  await sheet(
    'cast',
    [
      [
        ['vanguard', 431],
        ['ravager', 635],
        ['luna', 854],
      ],
      [
        ['skitter', 680],
        ['spitter', 608],
        ['behemoth', 632],
      ],
    ],
    512,
  )
  await sheet('utilities', [utilities.map((skill) => [skill, 384])], 478)
  if (errors.length) throw Error(errors.join(' / '))
} finally {
  await browser.close()
  server.close()
}
