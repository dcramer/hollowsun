import { constrainLight } from './lamp.js'
import { Appendages } from './appendages.js'
import * as T from '/three/build/three.module.min.js'
import { eyepiece, finish, primary, arms } from './armory.js'
import { sprint, weight, kick } from './handling.js'
import { kits, clamp, capacity } from './world.js'
import { darkness, charge } from './scouting.js'

const ease = (t, a = 0, b = 1) => T.MathUtils.smoothstep(t, a, b)
const follow = T.MathUtils.damp
const unit = new T.Vector3(0, 0, 1),
  from = new T.Vector3(),
  inverse = new T.Quaternion()
const shoulder = new T.Vector3()
const corner = new T.Vector3()
function cuffInFrame(sleeve, camera, visible) {
  // The four glass vertices are appended to the glove mesh. Keep a small
  // margin on re-entry so a running stride can't flicker the backup count.
  const vertices = sleeve.geometry.attributes.position
  const limit = visible ? 0.995 : 0.96
  for (let i = vertices.count - 4; i < vertices.count; i++) {
    corner.fromBufferAttribute(vertices, i).applyMatrix4(sleeve.matrixWorld).project(camera)
    if (Math.abs(corner.x) > limit || Math.abs(corner.y) > limit || Math.abs(corner.z) > 1) return false
  }
  return true
}
const neutral = new T.Euler(0, 0, 0, 'YXZ'),
  restRotation = new T.Quaternion()
function sleeve(m, hand, root, x, y, z) {
  root.updateMatrix()
  from.copy(hand.position).applyMatrix4(root.matrix)
  from.x += Math.sign(x) * 0.021
  from.y -= 0.016
  m.position.copy(from)
  shoulder.set(x, y, z).sub(from)
  m.scale.set(0.00089, 0.00089, shoulder.length() / 276)
  m.quaternion.setFromUnitVectors(unit, shoulder.normalize())
}
// A separate near plane keeps the gauntlets clear of the walls. The
// environment still controls their light, even while turning or sprinting.
export class Hands {
  constructor(glow) {
    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(60, 1, 0.037, 5)
    this.root = new T.Group()
    this.root.scale.setScalar(0.00087)
    this.material = finish()
    this.organs = new Appendages(this.material.uniforms)
    const { left, right, sleeve } = arms(this.material)
    this.left = left
    this.right = right
    this.sleeves = [sleeve, sleeve.clone()]
    this.ocular = eyepiece(this.material)
    this.scene.add(this.root, ...this.sleeves, this.ocular)
    this.flash = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        blending: T.AdditiveBlending,
        transparent: true,
        color: 0xffc36b,
        depthWrite: false,
      }),
    )
    this.age = 10

    this.focus = 0
    this.run = 0
    this.sway = this.lift = this.tilt = this.brake = this.pace = 0
    this.speed = 0
    this.bank = this.raise = this.fall = this.drop = 0
    this.cache = []
    this.active = false
  }
  discharge() {
    this.age = 0
  }
  illuminate(environment, cam, p, map, dt) {
    inverse.copy(cam.quaternion).invert()
    const u = this.material.uniforms
    const darknessHere = darkness(map, p)
    const factor = (1 - darknessHere * 0.9994) ** 1.65
    u.powered.value = !p.t && !!p.vision
    const sources = environment.hands
    sources.sort((a, b) => b.color.r + b.color.g - a.color.r - a.color.g)
    // Warm indirect spill is proportional to supply at the player. Keep
    // its colour separate from the directional beam and the window light.
    const supply = Math.max(0, charge(map, p))
    u.bounce.value.setRGB(0.009 + 0.17 * supply, 0.009 + 0.112 * supply, 0.012 + 0.066 * supply)
    for (let i = 0; i < 6; i++) {
      let l = u.lamps.value[i],
        d = u.directions.value[i],
        s = sources[i]
      if (i === 5) {
        const axis = environment.uniforms.lampAxis.value
        d.copy(axis).applyQuaternion(inverse)
        d.x -= 0.54
        d.y += 0.43
        d.normalize()
        l.setRGB(0.7, 0.84, 1).multiplyScalar(u.powered.value ? 0.48 : 0)
      } else if (s) {
        d.copy(s.dir).applyQuaternion(inverse)
        l.copy(s.color).multiplyScalar(factor * 1.04)
        u.bounce.value.r += l.r * 0.067
        u.bounce.value.g += l.g * 0.067
        u.bounce.value.b += l.b * 0.067
      } else l.setRGB(0, 0, 0)
    }
    u.bounce.value.multiplyScalar(factor)
    if (u.powered.value) u.bounce.value.addScalar(0.084)
    u.dampness.value = follow(
      u.dampness.value,
      p.z < -18.75 && p.z > -45 && Math.abs(p.x) < 69 ? 1 : 0,
      0.25,
      dt,
    )
    u.blast.value = 1 - ease(this.age, 0, 0.078)
  }
  update(cam, p, map, environment, aim, dt, time, motion, gait) {
    this.active = p.hp > 0 && !p.morph
    if (!this.active) return
    this.creature = !!p.t
    if (this.creature) {
      this.camera.aspect = cam.aspect
      this.camera.fov = 59
      this.camera.updateProjectionMatrix()
      this.organs.update(this.camera, p, dt, time, motion, environment.uniforms.echoTime.value, gait)
      return
    }
    const k = p.k
    if (this.k !== k) {
      this.k = k
      const w = (this.item = this.cache[k] ??= primary(this.material, k))
      this.root.clear()
      this.root.add(w.case, w.slide, w.mag, w.tab, this.left, this.right, this.flash)
      this.focus = this.run = 0
      this.drawTime = 0
      this.lastPitch = p.pitch
      this.lastYaw = p.yaw
    }
    const w = this.item
    const running = sprint(p) && p.walk > 3.5
    this.run = follow(this.run, running ? (p.vision ? 0.115 : 1) : 0, aim ? 26 : 10, dt)
    this.focus = follow(this.focus, aim && !p.reload ? 1 : 0, 18 / weight[k], dt)
    this.speed = follow(this.speed, p.ground ? Math.min(1, p.walk / 5) : 0, 12, dt)
    const torso = gait.keys.body
    const lateral = (p.vx || 0) * Math.cos(p.yaw) + (p.vz || 0) * Math.sin(p.yaw)
    const speed = (p.vx || 0) * Math.sin(p.yaw) - (p.vz || 0) * Math.cos(p.yaw)
    // Carry the weight through a stop or strafe. The forearms lag the
    // chest, with a longer settling time on the heavier fittings.
    this.pace = follow(this.pace, speed, 8 / weight[k], dt)
    this.brake = follow(this.brake, clamp(this.pace - speed, -4, 4), 15, dt)
    this.tilt = follow(this.tilt, clamp(lateral / 4, -1, 1), 10 / weight[k], dt)
    this.sway = follow(this.sway, torso[0] * 31 * this.speed, 13 / weight[k], dt)
    this.lift = follow(
      this.lift,
      clamp((torso[1] - gait.center) * 24, -1, 1) * this.speed,
      18 / weight[k],
      dt,
    )
    const yaw = p.yaw - this.lastYaw
    const dy = clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)) / Math.max(0.001, dt), -4, 4)
    const dp = clamp((p.pitch - this.lastPitch) / Math.max(0.001, dt), -4, 4)
    this.lastYaw = p.yaw
    this.lastPitch = p.pitch
    this.bank = follow(this.bank, dy * 0.025, 10, dt)
    this.raise = follow(this.raise, dp * 0.022, 11, dt)
    if (this.prevY < -2 && p.ground) this.drop = Math.min(1, -this.prevY / 8)
    this.prevY = p.vy || 0
    this.drop = follow(this.drop, 0, 10, dt)
    this.fall = follow(this.fall, clamp(this.prevY, -8, 8) * 0.0054, 11, dt)
    const duration = kits[k].reload * (p.gear === 'capacitor' ? 0.65 : 1)
    // Interpolate between network samples. A completed authoritative
    // reload or a refit always releases the support hand.
    const remaining = p.reload ? Math.max(0, p.reload - (time - (p.reloadAt ?? time))) : 0
    const t = 1 - clamp(remaining / duration, 0, 1)
    this.material.userData.display(p.ammo ?? 0, capacity(p), p.reserve ?? kits[k].reserve, p.reload ? t : -1)
    const reload = ease(t, 0, 0.16) * (1 - ease(t, 0.79, 1))
    const remove = ease(t, 0.16, 0.34) * (1 - ease(t, 0.45, 0.63))
    const reach = ease(t, 0, 0.145) * (1 - ease(t, 0.618, 0.723))
    const pull = ease(t, 0.71, 0.787) * (1 - ease(t, 0.79, 0.86))
    const rack = ease(t, 0.614, 0.738) * (1 - ease(t, 0.83, 0.982))
    const focus = this.focus,
      run = this.run
    const natural = (1 - focus) * motion
    const step = this.sway * natural
    const rise = this.lift * natural
    const breath = Math.sin(time * 1.98) * natural
    const equip = 1 - ease(this.drawTime, 0, 0.38)
    const recovery = [0.184, 0.37, 0.131, 0.338, 0.217][k]
    const recoilTime = Math.min(1, this.age / recovery)
    const firing = (1 - ease(recoilTime) - 0.121 * Math.sin(Math.PI * recoilTime)) * kick[k] * motion
    const chamber =
      k === 1 || k === 3
        ? ease(this.age, 0.155, 0.336) * (1 - ease(this.age, 0.394, 0.626)) * (1 - reload)
        : 0
    const draw = reload * 0.117 + equip * 0.3
    const lift = (0.008 * run + 0.007) * rise + 0.0022 * breath
    const h = focus * w.sight * 0.00087
    // The shorter Finch brings the wrist closer to the near camera.
    const hip = k === 2 ? -0.124 : -0.15
    this.root.position.set(
      0.192 * (1 - focus) -
        0.063 * reload -
        0.04 * run +
        step * 0.011 -
        (this.bank * 0.13 + this.tilt * 0.013) * natural,
      hip * (1 - focus) -
        h +
        lift +
        0.059 * reload -
        0.065 * run -
        0.31 * equip -
        (this.drop * 0.054 + this.fall * 0.44) * natural,
      -0.363 -
        0.03 * focus -
        draw * 0.25 +
        0.037 * run +
        firing * 1.27 +
        0.006 * rise +
        0.008 * chamber -
        this.brake * 0.006 * natural,
    )
    this.root.rotation.set(
      0.079 * (1 - focus) +
        firing * 2.91 +
        reload * 0.238 -
        0.85 * equip -
        (this.raise + this.fall + this.drop * 0.13) * natural -
        run * 0.244 +
        this.brake * 0.009 * natural,
      (0.147 + run * 0.416) * (1 - focus) + this.bank * natural - 0.248 * reload,
      -0.035 * (1 - focus) -
        0.67 * reload -
        0.098 * chamber -
        0.36 * run +
        step * 0.022 -
        this.tilt * 0.062 * natural +
        this.bank * 0.52 * natural +
        firing * 0.51,
      'YXZ',
    )
    const cycle = 1 - ease(this.age, 0.008, 0.096) + chamber * 1.3
    w.slide.position.z = cycle * 51 + pull * 99
    w.mag.position.set(-remove * 98, -remove * 349, remove * 75)
    w.mag.rotation.z = -remove * 0.32
    w.tab.position.set(-w.mass - 6, 0, -96)
    w.tab.rotation.x = Math.sin(time * 4.4) * 0.047 + run * 0.56 + step * 0.155 + this.fall * 3 + cycle * 0.29
    w.tab.rotation.z = reload * 0.46 + this.bank * 1.51
    this.right.position.set(19, -73, 30)
    this.right.rotation.x = 0.3
    const side = k === 1 || k === 4 ? 67 : 17
    this.left.position.set(
      -14 - side * reach - 74 * rack - remove * 86,
      -42 - reach * 93 - remove * 313 + 57 * rack - 35 * Math.sin(Math.PI * reach),
      w.grip +
        (w.ammo - w.grip) * reach +
        (-73 - w.grip) * rack +
        pull * 98 +
        remove * 81 +
        (k === 1 ? chamber * 61 : 0),
    )
    this.left.rotation.set(0.12 + reach * 1.45, 0.06 + pull * 0.23, -0.24 - reach * 1.1 - rack * 0.52)
    sleeve(this.sleeves[0], this.left, this.root, -0.267, -0.31, 0.062)
    sleeve(this.sleeves[1], this.right, this.root, 0.39, -0.355, 0.094)
    this.flash.position.set(0, 0, w.barrel - 29)
    this.flash.visible = this.age < 0.053
    this.flash.material.opacity = 1 - ease(this.age, 0, 0.055)
    this.flash.scale.setScalar(300 + kick[k] * 4200)
    this.camera.aspect = cam.aspect
    this.camera.fov = 59 + Math.max(0, 1.35 - cam.aspect) * 21
    this.camera.updateProjectionMatrix()
    w.lamp.visible = !!p.vision
    if (p.vision) {
      const { lampOrigin, lampAxis } = environment.uniforms
      const tip = lampOrigin.value,
        axis = lampAxis.value
      // Undo the near camera's FOV so the glass and beam project to
      // the same pixels even while the player moves into the sights.
      tip.copy(w.lamp.position).applyMatrix4(this.root.matrix)
      const fov = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((this.camera.fov * Math.PI) / 360)
      tip.x *= fov
      tip.y *= fov
      // Account for the presentation angle at the hip, retaining the
      // animated part of the turn, including the reload and draw.
      neutral.set(0.079 * (1 - focus), 0.147 * (1 - focus), -0.035 * (1 - focus))
      restRotation.setFromEuler(neutral).invert()
      axis.set(0, 0, -1).applyQuaternion(restRotation).applyQuaternion(this.root.quaternion)
      axis
        .set(axis.x - tip.x / 6, axis.y - tip.y / 6, axis.z)
        .normalize()
        .applyQuaternion(cam.quaternion)
      tip.applyQuaternion(cam.quaternion).add(cam.position)
      constrainLight(map, cam.position, tip)
    }
    this.drawTime += dt
    this.age += dt
  }
  render(renderer) {
    if (!this.active) return
    if (!this.creature) {
      const scoped = (this.ocular.visible = this.k === 3 && this.focus > 0.82)
      this.root.visible = this.sleeves[0].visible = this.sleeves[1].visible = !scoped
      if (scoped) {
        const half = 0.19 * Math.tan((this.camera.fov * Math.PI) / 360) * Math.min(1, this.camera.aspect)
        this.ocular.position.set(0, 0, -0.19)
        this.ocular.scale.setScalar((half * 0.824) / 89)
      }
    }
    renderer.clearDepth()
    renderer.render(this.creature ? this.organs.scene : this.scene, this.camera)
    this.cuffVisible =
      !this.creature && !this.ocular.visible && cuffInFrame(this.sleeves[0], this.camera, this.cuffVisible)
  }
  dispose() {
    for (const w of this.cache)
      if (w) for (const piece of [w.case, w.slide, w.mag, w.tab]) piece.geometry.dispose()
    for (const part of [this.left, this.right, this.sleeves[0]]) part.geometry.dispose()
    this.ocular.geometry.dispose()
    this.organs.dispose()
    this.flash.material.dispose()
    this.material.dispose()
  }
}
