import { water } from './water.js'
import { syncCycle, sampleAction } from './motion.js'
import { collapse } from './fallen.js'
import { Hands } from './firstperson.js'
import { kick } from './handling.js'
import { Fragments } from './particles.js'
import { model, structure, molt } from './structures.js'
import { footprint, siteError } from './fieldworks.js'
import { swing } from './pendulums.js'
import { eyes, actorSight } from './vision.js'
import { textureAsset, texturesReady } from './assets.js'
import { armor, pose } from './beasts.js'
import * as T from '/three/build/three.module.min.js'
import { behindWall, body, brood, colors, eyeHeight, dist, clamp } from './world.js'
import { Parts, haloTexture, halo, ring, surface } from './models.js'
import { well } from './well.js'
import { Optics } from './optics.js'
import { terrain } from './terrain.js'

const forward = new T.Vector3(0, 0, 1)

const wallPose = new T.Quaternion(),
  turnPose = new T.Euler()
const scratch = new T.Vector3()

function texture(path, repeat) {
  const tex = textureAsset(path)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  tex.anisotropy = 4
  if (repeat) tex.repeat.set(repeat, repeat)
  return tex
}
const tex = {
  deck: texture('deckplate', 1),
  vault: texture('service', 1),
  tracery: texture('horizon'),
  wall: texture('bulkhead', 1),

  halo: haloTexture(),
}
await texturesReady()
const grit = tex.wall.clone()
grit.colorSpace = T.NoColorSpace
grit.needsUpdate = true
surface.map = grit
surface.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
      vec3 grains=texture2D(map,vMapUv*3.8).rgb;
      vec3 pits=texture2D(map,vMapUv*1.2).rgb;
      float wear=clamp((grains.r-.67)*1.9+(pits.b-.55)*.9,-.52,.2);
      diffuseColor.rgb*=.83+wear;
    `,
    )
    .replace(
      '#include <opaque_fragment>',
      `
      float rim=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight*=vec3(.46,.49,.56);
      
      #include <opaque_fragment>
      `,
    )
  actorSight(shader, false)
}
const objects = new Map()
function clone(key, make) {
  if (!objects.has(key)) objects.set(key, make())
  return objects.get(key).clone()
}
function distantPilot(t) {
  const b = new Parts()
  if (t) {
    b.gem(0x942532, 0, 0.78, 0, 0.65, 0.65, 0.91)
    b.gem(0xff4824, 0, 1.1, 0, 0.34, 0.32, 0.7, 0, 0, 0, true)
    for (const side of [-1, 1])
      for (let j = -1; j <= 1; j++)
        b.gem(0x251023, 0.58 * side, 0.44, 0.48 * j, 0.18, 0.54, 0.18, 0, 0, side * 0.45)
    return b.group()
  }
  const shell = t ? 0xbf391e : 0xffedd1
  b.box(0x172332, 0, 0.45, 0, 0.42, 0.86, 0.24)
  b.box(t ? 0x921a17 : 0x07668a, 0, 1.14, 0, 0.53, 0.65, 0.36)
  b.box(shell, 0, 1.39, 0, 0.9, 0.23, 0.41)
  b.box(shell, 0, 1.715, 0, 0.391, 0.39, 0.4)
  b.box(0x242227, 0.08, 1.25, -0.452, 0.29, 0.163, 0.871)
  b.box(colors[t], 0, 1.32, 0.207, 0.24, 0.3, 0.05, 0, 0, 0, true)
  return b.group()
}
function addLight(group, c, y, s) {
  const l = halo(tex.halo, c, s)
  l.position.y = y
  group.add(l)
  return l
}
function dispose(obj) {
  obj.traverse((m) => {
    if (m.geometry) m.geometry.dispose()
    if (m.material) {
      if (m.material.map?.isCanvasTexture && m.material.map !== tex.halo) m.material.map.dispose()
      m.material.dispose()
    }
  })
}
export class View {
  constructor(canvas, map) {
    this.map = map
    this.walls = map.walls.filter((b) => b.kind === 'wall')
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    const renderer = this.renderer
    const ctx = renderer.getContext(),
      debug = ctx.getExtension('WEBGL_debug_renderer_info')
    this.software =
      !!debug && /swiftshader|llvmpipe|software/i.test(ctx.getParameter(debug.UNMASKED_RENDERER_WEBGL))
    this.hands = new Hands(tex.halo)
    this.step = 0
    this.stride = { phase: 0 }
    this.optics = new Optics(this.software, renderer)
    this.resolution = this.software ? 0.87 : 1
    this.slowFrames = 0
    if (this.software) {
      tex.wall.anisotropy = tex.deck.anisotropy = grit.anisotropy = 1
    }
    renderer.autoClear = false
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap

    this.scene = new T.Scene()
    this.scene.background = new T.Color(0x0a1521)

    this.camera = new T.PerspectiveCamera(78, 1, 0.055, 350)
    this.camera.rotation.order = 'YXZ'
    this.mapCamera = new T.OrthographicCamera(-64, 64, 38, -38, 0.1, 200)
    this.mapCamera.rotation.x = -Math.PI / 2
    this.fx = terrain(this.scene, map, tex, this.software)
    const pool = water(this.scene, this.scene.userData.light, tex.halo)
    this.stepInWater = pool.step
    this.drops = pool.drops
    this.actors = new Map()
    this.fallen = new Map()
    this.sites = new Map()
    this.preview = new T.Mesh(
      new T.BoxGeometry(),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.47, depthWrite: false }),
    )
    this.scene.add(this.preview)
    this.missiles = new Map()
    this.mothMaterial = new T.MeshStandardMaterial({ color: 0xffaf63, emissive: 0x8b2713 })
    this.droplet = new T.SphereGeometry(0.075, 6, 4)
    this.splatMaterials = Object.fromEntries(
      [
        [2, 0xbeb231],
        [3, 0xff9452],
        [5, 0xd44122],
      ].map(([i, color]) => [
        i,
        new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.34 }),
      ]),
    )
    this.effects = []
    this.debris = new Fragments(this.scene)
    this.fields = new Map()
    this.shadow = new T.Mesh(
      new T.PlaneGeometry(2.7, 2.7),
      new T.MeshBasicMaterial({
        color: 0x0b0908,
        transparent: true,
        opacity: 0.98,
        map: tex.halo,
        depthWrite: false,
      }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.position.y = 0.042
    this.px = this.pz = 0
    this.zoom = 1
    this.recoil = 0
    this.relay = map.points.map((n, i) => {
      const g = new T.Group()
      const outer = ring(map.rad, 0xffc548, 0.087, 0.59),
        inner = ring(map.rad - 0.26, 0xffc548, 0.028, 0.47)
      outer.position.y = 0.071
      inner.position.y = 0.07
      const aura = addLight(g, 0xff782d, 1, 2.55)
      const line = new T.Mesh(
        new T.CylinderGeometry(0.025, 0.048, 11, 6),
        new T.MeshBasicMaterial({ color: 0xffdc80, transparent: true, opacity: 0.7, depthWrite: false }),
      )
      line.position.y = 6
      const casting = well(i)
      g.add(outer, inner, line, casting.group)
      g.position.set(n.x, 0, n.z)
      this.scene.add(g)
      return { g, outer, inner, aura, line, casting }
    })

    this.materials = colors.map((c) => new T.MeshBasicMaterial({ color: c }))
    this.spark = new T.OctahedronGeometry(0.12)
  }
  project(x, y, z) {
    const p = scratch.set(x, y, z).project(this.activeCam)
    return {
      x: ((p.x + 1) * this.width) / 2,
      y: ((1 - p.y) * this.height) / 2,
      visible: p.z > 0 && p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1,
    }
  }
  ground(x, y) {
    return { x: (x - this.width / 2) / this.scale + this.px, z: (y - this.height / 2) / this.scale + this.pz }
  }
  pan(x, y) {
    this.px = clamp(this.px - x / this.scale, -this.map.w, this.map.w)
    this.pz = clamp(this.pz - y / this.scale, -this.map.d, this.map.d)
  }
  adjustZoom(x, y, amount) {
    const prev = this.zoom
    this.zoom = clamp(this.zoom * Math.exp(-amount * 0.0015), 1, 4)
    this.pan((x - this.width / 2) * (prev / this.zoom - 1), (y - this.height / 2) * (prev / this.zoom - 1))
    if (this.zoom === 1) this.px = this.pz = 0
  }
  resize(w, h, quality) {
    if (this.width === w && this.height === h && this.quality === quality) return
    this.width = w
    this.height = h
    this.quality = quality
    this.renderer.setSize(Math.floor(w * quality), Math.floor(h * quality), false)
    this.camera.aspect = w / h

    this.camera.updateProjectionMatrix()
  }
  volley(state, me, comm, clock, dt) {
    const active = new Set()
    for (const [id, k, x, y, z, vx, vy, vz] of state.spores || []) {
      active.add(id)
      let g = this.missiles.get(id)
      if (!g) {
        g = clone('spore' + k, () => {
          const b = new Parts(),
            ball = new T.SphereGeometry(1, 12, 8)
          if (k === 5) {
            b.gem(0xca9c57, 0, 0, 0, 0.07, 0.07, 0.33)
            b.gem(0xbc4111, 0, 0, 0.19, 0.054, 0.054, 0.129, 0, 0, 0, true)
          } else if (k === 2) {
            b.add(ball, 0x514119, 0, 0, 0, 0.158, 0.142, 0.225)
            for (let n = 0; n < 8; n++) {
              const a = n * 2.4
              b.add(
                ball,
                n % 2 ? 0xc2b82e : 0x8fa117,
                0.114 * Math.cos(a),
                0.117 * Math.sin(a),
                0.07 * Math.sin(n),
                0.061,
                0.051,
                0.115,
                0,
                0,
                0,
                n % 2 === 0,
              )
            }
          } else {
            b.add(ball, 0xffac66, 0, 0, 0, 0.046, 0.042, 0.188, 0, 0, 0, true)
          }
          const obj = b.group()
          if (k === 3) {
            for (const sign of [-1, 1]) {
              const wing = new T.Mesh(new T.SphereGeometry(1, 12, 6), this.mothMaterial)
              wing.position.x = sign * 0.142
              wing.scale.set(0.158, 0.017, 0.12)
              wing.name = sign === 1 ? 'left' : 'right'
              obj.add(wing)
            }
          }
          obj.add(halo(tex.halo, k === 2 ? 0xcab337 : 0xff6532, k === 5 ? 0.42 : 1.08, 0.49))
          return obj
        })
        this.missiles.set(id, g)
        this.scene.add(g)
        g.position.set(x, y, z)
      }
      g.visible = !comm && dist(me, { x, z }) < 44
      if (!g.visible) continue
      g.position.lerp(scratch.set(x, y, z), Math.min(1, dt * 34))
      g.quaternion.setFromUnitVectors(forward, scratch.set(vx, vy, vz).normalize())
      if (k === 3) {
        const beat = Math.sin(clock * 47 + id)
        g.getObjectByName('left').rotation.z = beat
        g.getObjectByName('right').rotation.z = -beat
      } else g.rotateZ(clock * 6)
      if (k !== 5) this.scene.userData.light.glint(g.position, k === 2 ? 0xa6b328 : 0xff8128, 2.5, 1.2)
    }
    for (const [id, m] of this.missiles)
      if (!active.has(id)) {
        this.scene.remove(m)
        this.missiles.delete(id)
      }
  }
  splat(k, x, y, z) {
    const color = k === 3 ? 0xff944b : k === 5 ? 0xe3502b : 0xc5bd35
    const material = this.splatMaterials[k]
    if (k === 2) this.debris.impact(new T.Vector3(x, y, z), new T.Vector3(0, 0.8, 0), 'acid')
    for (let i = 0; i < 12; i++) {
      const mesh = new T.Mesh(this.droplet, material)
      mesh.position.set(x, y, z)
      const velocity = new T.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.24,
        Math.random() - 0.5,
      ).multiplyScalar(7)
      mesh.scale.setScalar(0.5 + Math.random() * 0.8)
      this.scene.add(mesh)
      this.effects.push({ mesh, life: 0.25 + Math.random() * 0.29, velocity })
    }
    this.scene.userData.light.pulse(new T.Vector3(x, y, z), color, 4.7, 4.2, 0.32)
  }
  slash(q, target) {
    if (!q || !target || target.x == null) return
    const back = new T.Vector3(q.x - target.x, 0.21, q.z - target.z).normalize()
    const point = new T.Vector3(target.x, (target.y || 0) + Math.min(1.4, target.h || 0.95), target.z)
    point.addScaledVector(back, target.r || 0.34)
    this.debris.impact(point, back, target.kind ? 'metal' : 'blood')
    if (!target.kind) this.debris.impact(point, back, 'metal', true)
  }
  shot(q, x, y, z, me, hit = 'stone', pellet = false, arrival = false) {
    if (q?.t === 1) {
      this.splat(5, x, y, z)
      return
    }
    if (!q) return
    if (me && !arrival && !pellet) {
      this.recoil = 1
      this.hands.discharge()
    }
    const actor = this.actors.get(q.id)
    if (actor && !arrival && !pellet) actor.userData.recoil = 1
    const a = new T.Vector3(q.x, q.kind ? 1.9 : q.y + eyeHeight(this.map, q) - 0.24, q.z)
    const b = new T.Vector3(x, y, z)
    if (me) {
      a.set(q.t ? 0.58 : 0.28, -0.12, -1.12)
      a.applyQuaternion(this.camera.quaternion).add(this.camera.position)
    }
    if (!arrival) this.debris.discharge(a, b, pellet)
    if (hit !== 'miss') this.debris.impact(b, a.clone().sub(b).normalize(), hit, pellet)
    if (!pellet) {
      if (!arrival) this.scene.userData.light.pulse(a, 0xffb66b, 6.6, 6.6, 0.091)
      if (hit !== 'miss')
        this.scene.userData.light.pulse(b, hit === 'sap' ? 0xd6380f : 0xff9335, 2.4, 2, 0.147)
    }
  }
  flash(pos, t, size, duration) {
    const sprite = halo(tex.halo, colors[t], size, 0.96)
    sprite.position.copy(pos)
    this.scene.add(sprite)
    this.effects.push({ mesh: sprite, life: duration, fade: duration })
  }
  cast(t, k, x, z) {
    if (t && k === 0) return
    const r = t ? [2, 2, 7, 2, 7][k] : [2, 2, 10, 28, 6][k]
    this.flash(new T.Vector3(x, 1, z), t, k === 2 ? 7 : 3, 0.4)
    if (t && k === 2) this.splat(2, x, 1, z)
    if (r > 2) {
      const mesh = ring(1, t ? (k === 2 ? 0xb8cd59 : 0xff5e28) : 0xffda89, 0.039, 0.88)
      mesh.position.set(x, 0.126, z)
      this.scene.add(mesh)
      this.effects.push({ mesh, life: 0.58, fade: 0.58, wave: r })
    }
    if (t && k === 4) this.burst(x, z, t, 'slam')
  }
  fall(id) {
    const actor = this.actors.get(id)
    if (!actor?.visible || !actor.userData.lastPose || actor.userData.lod.visible) return
    this.actors.delete(id)
    if (actor.userData.lamp) actor.userData.lamp.visible = false
    this.fallen.set(actor, collapse(actor, this.map))
  }
  burst(x, z, t, kind) {
    if (kind === 'suit') return
    if (kind === 'purge') {
      this.scene.userData.light.pulse(new T.Vector3(x, 0.45, z), 0x89e7ff, 7, 16, 0.73)
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          d = new T.Vector3(Math.cos(a), 0.16, Math.sin(a))
        this.debris.impact(new T.Vector3(x, 0.08, z).addScaledVector(d, 0.48), d, 'stone', false)
      }
      return
    }
    const s = kind === 'storm' ? 3 : 1.6
    this.flash(new T.Vector3(x, 1, z), t, 6 * s, 0.35)
    if (kind === 'slam') {
      for (let j = 0; j < 14; j++) {
        const a = (j * Math.PI) / 7,
          d = new T.Vector3(Math.sin(a), 0.42, Math.cos(a))
        this.debris.impact(new T.Vector3(x, 0.07, z).addScaledVector(d, 0.87), d, 'stone', true)
      }
    }
    this.scene.userData.light.pulse(new T.Vector3(x, 1, z), t ? 0xff4519 : 0xffc775, 8 * s, 10 * s, 0.56)
    for (let i = 0; i < 13; i++) {
      const mesh = new T.Mesh(this.spark, this.materials[t])
      mesh.position.set(x, 1, z)
      const velocity = new T.Vector3(
        Math.random() - 0.5,
        Math.random() * 0.63,
        Math.random() - 0.5,
      ).multiplyScalar(12 * s)
      this.scene.add(mesh)
      this.effects.push({ mesh, life: 0.36 + Math.random() * 0.42, velocity })
    }
  }
  sync(state, me, comm, dt, clock) {
    for (const [g, advance] of this.fallen) {
      if (advance(dt, comm) && this.lastRound === state.round) continue
      this.scene.remove(g)
      g.userData.rig.dispose()
      g.userData.shield.material.dispose()
      this.fallen.delete(g)
    }
    this.lastRound = state.round
    this.volley(state, me, comm, clock, dt)
    this.debris.draw(dt, comm)
    this.preview.visible = !!this.placing && !comm && me.hp > 0
    if (this.preview.visible) {
      const f = footprint(me)
      this.siteProblem = siteError(this.map, state, me, f)
      this.preview.geometry = model('cover' + me.t)
      this.preview.rotation.y = f.turn ? Math.PI / 2 : 0
      this.preview.position.set(f.x, 0, f.z)
      this.preview.material.color.set(this.siteProblem ? 0xff5149 : 0x74ffc7)
    }
    for (const [id, g] of this.actors)
      if (!state.players.some((q) => q.id === id && q.t === g.userData.t && (!q.t || q.k === g.userData.k))) {
        this.scene.remove(g)
        g.userData.rig?.dispose()
        g.userData.shield.material.dispose()
        this.actors.delete(id)
      }
    for (const q of state.players) {
      let g = this.actors.get(q.id)
      if (q.hp <= 0) {
        if (g) g.visible = false
        continue
      }
      if (!g) {
        g = armor(q.t, q.k)
        g.userData.k = q.k
        g.userData.t = q.t
        g.position.set(q.x, q.y, q.z)
        g.traverse((m) => {
          if (m.isMesh) m.castShadow = m.receiveShadow = true
        })
        g.userData.contact = this.shadow.clone()
        if (q.t)
          g.userData.contact.scale.set(
            [0.65, 1.67, 1.23, 0.76, 2.62][q.k],
            [0.89, 2, 1.25, 0.68, 3.19][q.k],
            1,
          )
        g.add(g.userData.contact)
        const lod = clone('lod' + q.t, () => distantPilot(q.t))
        g.add(lod)
        g.userData.lod = lod
        const shield = addLight(g, colors[q.t], 3)
        g.userData.shield = shield
        this.scene.add(g)
        this.actors.set(q.id, g)
      }
      if (!g.visible) {
        g.position.set(q.x, q.y, q.z)
        g.userData.phase = undefined
        g.userData.lastPose = null
      }
      g.visible = comm
        ? !q.unseen
        : q.id !== me.id &&
          (q.t !== me.t || dist(me, q) > (q.t ? body[q.k].hit * 1.28 : 0.87)) &&
          !behindWall(this.walls, me, q, q.t ? 1.55 : 1)
      if (!g.visible) continue
      const last = g.userData.lastPose
      if (last && last.hp > q.hp && g.userData.lastHp !== q.hp) {
        g.userData.stagger = Math.min(1, 0.3 + ((last.hp - q.hp) / Math.max(1, q.max || last.hp)) * 2.5)
        g.userData.flinchSide = -(g.userData.flinchSide || 1)
      }
      g.userData.lastPose = q
      g.userData.lastHp = q.hp
      const low = comm && this.zoom < 2
      g.userData.lod.visible = low
      g.children[0].visible = !low
      const elapsed = comm ? 0 : clamp(clock - (state.received ?? clock), 0, 0.1)
      const lead = Math.min(elapsed, 0.045)
      const tx = q.x + (q.vx || 0) * lead,
        tz = q.z + (q.vz || 0) * lead
      scratch.set(tx, q.y + (q.vy || 0) * lead, tz)
      const yaw = -q.yaw
      const ahead = g.userData.yaw ?? yaw
      const angle = yaw - ahead
      g.userData.yaw = ahead + Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 29))
      // YXZ keeps the pitch in the wall's local frame. Pivot the feet
      // back onto the actual wall surface as the climber rolls onto it.
      if (q.cling) {
        const azimuth = ((2 - q.cling) * Math.PI) / 2
        turnPose.set(Math.PI / 2, azimuth, 0, 'YXZ')
        scratch.x -= (q.grip || 0.32) * Math.sin(azimuth)
        scratch.z -= (q.grip || 0.32) * Math.cos(azimuth)
      } else turnPose.set(0, g.userData.yaw, 0, 'YXZ')
      g.position.lerp(scratch, 1 - Math.exp(-dt * 22))
      wallPose.setFromEuler(turnPose)
      if (g.userData.wasClimbing || q.cling) g.quaternion.slerp(wallPose, 1 - Math.exp(-dt * 18))
      else g.quaternion.copy(wallPose)
      g.userData.wasClimbing = q.cling || g.quaternion.angleTo(wallPose) > 0.012
      g.userData.contact.visible = !q.cling && q.ground
      g.userData.skill = Math.max(0, (g.userData.skill || 0) - dt * 1.7)

      if (!low) {
        if (q.cycle != null && g.userData.cycleAt !== state.time) {
          g.userData.phase = syncCycle(g.userData.phase, q.cycle)
          g.userData.cycleAt = state.time
        }
        const phase = q.swing ? clamp(1 - (Math.abs(q.swing) - elapsed) / brood[q.k].delay, 0, 1) : 0
        g.userData.side = q.swing > 0
        pose(g, q, state.time + lead, phase, dt, this.map)
      }

      if (q.t) {
        if (!low && (q.morph || g.userData.cyst)) molt(g, q)
        else if (g.userData.cyst) g.userData.cyst.visible = false
      }
      g.userData.shield.visible = q.shield > 0 || q.safe > 0 || q.carrying
      g.userData.shield.material.color.set(q.carrying ? 0xffb734 : colors[q.t])
    }
    for (const [id, g] of this.sites)
      if (!state.buildings.some((q) => q.id === id)) {
        this.scene.remove(g)
        g.userData.release()
        this.sites.delete(id)
      }
    for (const q of state.buildings) {
      let g = this.sites.get(q.id)
      if (!g) {
        g = structure(q, tex.halo, this.scene.userData.light)
        const shadow = this.shadow.clone()
        shadow.scale.set(q.r * 1.37, q.kind === 'cover' ? 0.62 : q.r * 1.37, 1)
        g.add(shadow)
        this.scene.add(g)
        this.sites.set(q.id, g)
      }
      g.visible = q.hp > 0 && (comm ? !q.unseen : !behindWall(this.walls, me, q, q.r + 1))
      if (g.visible)
        g.userData.update(
          q,
          clock,
          dt,
          !comm && dist(me, q) < 24 ? this.debris : null,
          q.site && this.map.faults?.[state.points.findIndex((n) => n.id === q.site)],
          state.time,
        )
    }
    state.points.forEach((n, i) => {
      const r = this.relay[i]
      r.g.visible = !n.unknown && (!n.stale || comm)
      r.line.visible = comm
      const active = comm || !(this.map.faults?.[i] > 0.05)
      r.outer.visible = r.inner.visible = comm
      r.aura.visible = !n.rig && active
      if (n.owner !== r.owner) {
        r.owner = n.owner
        for (const o of [r.inner, r.outer, r.aura, r.line]) o.material.color.set(colors[n.owner] || 0xff7621)
      }
      if (!r.g.visible) return
      r.casting.group.visible = !comm && !behindWall(this.walls, me, n, 2.45)
      if (!r.casting.group.visible) {
        r.aura.visible = false
        return
      }
      r.casting.update(n, n.rig && state.buildings.find((b) => b.site === n.id), clock, active)
      if (active && !n.rig && dist(me, n) < 12)
        this.scene.userData.light.glint(
          new T.Vector3(n.x, 1.01, n.z),
          colors[n.owner] || 0xff7526,
          3.2,
          1.32 + 0.18 * Math.sin(clock * 2 + i),
        )
      r.aura.material.opacity = 0.26 + 0.065 * Math.sin(clock * 4)
    })
    const current = new Set()
    for (const field of state.effects) {
      const key = [field.x, field.z, field.kind, field.t].join()
      current.add(key)
      let area = this.fields.get(key)
      const storm = field.kind === 'storm'
      if (!area) {
        area = new T.Group()
        const hue = storm ? 0xff5538 : 0x6dffcc,
          r = storm ? (field.t ? 10 : 8) : field.kind === 'ward' ? 6 : 12
        const border = ring(r, hue, 0.25)
        const veil = new T.Mesh(
          new T.CylinderGeometry(r, r, 4, 48, 1, true),
          new T.MeshBasicMaterial({
            color: hue,
            transparent: true,
            opacity: 0.22,
            side: T.DoubleSide,
            depthWrite: false,
            blending: T.AdditiveBlending,
          }),
        )
        veil.position.y = 2
        const ray = new T.Mesh(
          new T.CylinderGeometry(0.15, 0.39, 55, 8),
          new T.MeshBasicMaterial({ color: hue }),
        )
        ray.position.y = 27
        area.add(border, veil, ray)
        addLight(area, hue, 1, 12)
        area.position.set(field.x, 0.062, field.z)
        this.scene.add(area)
        this.fields.set(key, area)
      }
      area.children[1].scale.y = 0.6 + Math.sin(clock * 9) * 0.32
      area.children[2].scale.x = area.children[2].scale.z = storm ? 1 / (field.time + 0.2) : 1
    }
    for (const [key, area] of this.fields)
      if (!current.has(key)) {
        this.scene.remove(area)
        this.fields.delete(key)
        dispose(area)
      }
    this.effects = this.effects.filter((e) => {
      e.life -= dt
      if (e.life <= 0) {
        this.scene.remove(e.mesh)
        if (e.fade) e.mesh.material.dispose()
        if (e.wave) e.mesh.geometry.dispose()
        return false
      }
      if (e.wave) e.mesh.scale.setScalar(e.wave * (1 - (e.life / e.fade) ** 2))
      if (e.velocity) {
        e.velocity.y -= dt * 18
        e.mesh.position.addScaledVector(e.velocity, dt)
        e.mesh.scale.setScalar(e.life * 1.5)
      }
      if (e.fade) e.mesh.material.opacity = e.life / e.fade
      return true
    })
  }
  // Finish an actual field frame before taking a live slot. Compiling just
  // the world misses the rig, shadow, first person and optical passes.
  async prepare({ team, k }) {
    const p = {
      id: -1,
      x: -65.8,
      z: 3.65,
      y: 0,
      hp: 100,
      t: +(team === 1),
      k: k || 0,
      ground: true,
      walk: 0,
      yaw: 1.26,
      pitch: 0,
      vision: true,
      u: 0,
    }
    const players = [
      p,
      ...[0, 1].map((t) => ({ ...p, id: -2 - t, x: -60.2, z: 2 - 2 * t, t, k: 0, vision: false })),
    ]
    const state = { players, points: this.map.points, buildings: [], effects: [], time: 0 }
    this.draw(
      state,
      p,
      false,
      { quality: 0.5, fov: 78, shake: false },
      0.016,
      performance.now() * 0.001,
      false,
    )
    this.hands.k = undefined
    const gl = this.renderer.getContext()
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (fence) {
      gl.flush()
      while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
        await new Promise((resolve) => setTimeout(resolve, 16))
      }
      gl.deleteSync(fence)
    }
    if (gl.isContextLost()) throw Error('WebGL 2 unavailable')
    this.renderer.clear()
  }
  draw(state, p, comm, prefs, dt, clock, aiming) {
    const w = innerWidth,
      h = innerHeight
    this.steady = dt < 0.023 ? (this.steady || 0) + 1 : 0
    if (this.steady >= 180) {
      this.resolution = Math.min(this.software ? 0.87 : 1, this.resolution + 0.07)
      this.steady = 0
    }
    if (dt > 0.04) this.slowFrames++
    else this.slowFrames = Math.max(0, this.slowFrames - 1)
    if (this.slowFrames > 9) {
      this.resolution = Math.max(this.software ? 0.55 : 0.72, this.resolution - 0.14)
      this.slowFrames = 0
    }
    this.resize(w, h, Math.max(0.45, prefs.quality * this.resolution))
    this.drops.visible = !comm
    this.sync(state, p, comm, dt, clock)
    this.scale =
      Math.min(w / (this.map.w * 2 + 6), Math.max(h * 0.5, h - 196) / (this.map.d * 2 + 5)) * this.zoom
    const cam = (this.activeCam = comm ? this.mapCamera : this.camera)

    if (comm) {
      Object.assign(cam, {
        left: -w / 2 / this.scale,
        right: w / 2 / this.scale,
        top: h / 2 / this.scale,
        bottom: -h / 2 / this.scale,
      })
      cam.position.set(this.px, 110, this.pz)
    } else {
      aiming = aiming && !p.reload
      const k = +prefs.shake
      const walk = p.ground && !p.dash && p.walk > 0.1 ? Math.min(1, p.walk / 7.5) * k : 0
      const gait = this.stride
      gait.air = Number(!p.ground && !p.cling)
      gait.duck = p.crouch || 0
      const speed = p.cling ? Math.abs(p.vy) : p.walk || 0
      sampleAction(gait, p.t ? p.k : 5, p, speed, dt)
      this.step = gait.phase
      const body = gait.keys.body
      // Preserve the aim direction. Let the camera settle into the planted
      // foot using just the change in torso height relative to its mean.
      gait.center = T.MathUtils.damp(gait.center ?? body[1], body[1], 9, dt)
      const bob = clamp((body[1] - gait.center) * 18, -1, 1) * walk * (aiming ? 0.12 : 1)
      cam.fov +=
        (prefs.fov * (aiming ? (!p.t && p.k === 3 ? 0.38 : 0.72) : 1) - cam.fov) * Math.min(1, dt * 14)
      if (p.hp) {
        this.eyeLevel = eyeHeight(this.map, p)
        this.fallAge = 0
      } else this.fallAge = Math.min(0.66, (this.fallAge || 0) + dt)
      const fall = T.MathUtils.smoothstep(this.fallAge, 0, 0.52)
      const hit = p.hp ? Math.max(0, 1 - (clock - (this.hurtAt ?? -1)) / 0.26) : 0
      const weight = Math.sin(Math.PI * hit) * hit * k
      const head = T.MathUtils.lerp(this.eyeLevel || 0.55, 0.24, fall)
      cam.position.set(p.x, p.y + head + bob * 0.022 - weight * 0.066, p.z)
      if (p.correction && p.hp) cam.position.add(p.correction)
      cam.rotation.set(
        p.pitch + this.recoil * (kick[p.k] || 0.011) * k + 0.031 * weight + (0.063 - p.pitch) * fall,
        -p.yaw,
        body[5] * walk * 0.042 * (aiming ? 0.1 : 1) +
          (p.cling ? 0.073 * k : 0) +
          (0.57 * fall + 0.039 * weight) * k,
        'YXZ',
      )
      this.recoil = Math.max(0, this.recoil - dt * 7.4)
    }
    cam.updateProjectionMatrix()
    this.renderer.shadowMap.autoUpdate = !comm
    const seconds = (state.time || 0) + Math.max(0, Math.min(0.12, clock - (state.received ?? clock)))
    swing(this.map, seconds)
    eyes(p, comm, this.map, state.players, seconds, this.actors)
    if (!comm) {
      this.hands.update(
        cam,
        p,
        this.map,
        this.scene.userData.light,
        aiming,
        dt,
        clock,
        +prefs.shake,
        this.stride,
      )
    }
    this.fx(cam, clock, comm, state)
    if (!comm) {
      if (this.hands.active) this.hands.illuminate(this.scene.userData.light, cam, p, this.map, dt)
      // Even if the next snapshot is late, the film must keep draining.
      const visorTime = (state.time || 0) + Math.max(0, clock - (state.received ?? clock))
      this.optics.draw(this.renderer, this.scene, cam, this.hands, state.visor, visorTime)
    } else {
      this.renderer.clear()
      this.renderer.render(this.scene, cam)
    }
  }
  destroy() {
    for (const g of this.fallen.keys()) g.userData.rig.dispose()
    for (const g of this.actors.values()) g.userData.rig?.dispose()
    this.hands.dispose()
    this.optics.dispose()
    this.scene.userData.light.dispose()
    dispose(this.scene)

    this.spark.dispose()
    this.mothMaterial.dispose()
    this.droplet.dispose()
    for (const m of Object.values(this.splatMaterials)) m.dispose()
    for (const material of this.materials) material.dispose()
    this.debris.mesh.dispose()
    this.renderer.dispose()
  }
}
