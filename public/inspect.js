// A local field-manual scene. Use live models, equipment sockets, animation,
// room lights and the player's lamp without entering a multiplayer slot.
import { arena, body, brood, kits, utilities } from './world.js'
import { energize } from './power.js'
import { regions, multiplier } from './zones.js'
import * as T from '/three/build/three.module.min.js'

const el = (selector) => document.querySelector(selector)
const canvas = el('canvas')
const camera = {
  id: 5,
  t: 0,
  k: 0,
  u: 0,
  x: -2.07,
  y: 0,
  yaw: Math.PI,
  ground: true,
  hp: 125,
  max: 125,
  walk: 0,
  crouch: 0,
  ammo: 30,
  cd: 0,
  reload: 0,
  stalk: 0,
  safe: 0,
  vision: true,
}
const map = arena()
const state = { players: [camera], buildings: [], points: map.points, effects: [], time: 0 }
const prefs = { quality: 1, shake: false }
const names = [...brood.map((b) => b.name), 'Vanguard']
const actions = ['Idle', 'Run', 'Crouch', 'Attack']
let attackStart = 0
let index = 5,
  turn = -0.51,
  zoom = 1,
  pitch = 0,
  mode = 0,
  drag,
  view

// These shells exist only in the field manual. Share the server's dimensions
// and attach them to the actual animated joints in bind space.
const sphere = new T.SphereGeometry(1, 32, 20)
function shell(color) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { ink: { value: new T.Color(color) } },
    vertexShader: `
      varying vec3 n,v;
      void main(){
        n=normalMatrix*normal;
        vec4 at=modelViewMatrix*vec4(position,1.);
        v=-at.xyz;
        gl_Position=projectionMatrix*at;
      }`,
    fragmentShader: `
      uniform vec3 ink;
      varying vec3 n,v;
      void main(){
        float rim=1.-abs(dot(normalize(n),normalize(v)));
        float stripe=.5+.5*cos(gl_FragCoord.y*1.57);
        gl_FragColor=vec4(ink*(1.2+rim*2.),.098+.72*rim*rim+.055*stripe);
      }`,
  })
}
const plate = shell(0x30dcff),
  weak = shell(0xff6529)
const toEye = new T.Vector3()
function highlight(actor) {
  if (!actor) return
  if (actor.userData.regions) {
    for (const mark of actor.userData.regions)
      if (mark.material === plate) {
        mark.worldToLocal(toEye.copy(view.camera.position))
        toEye.multiply(mark.scale).normalize()
        mark.visible = toEye.z < -0.38
      }
    return
  }
  const marks = (actor.userData.regions = [])
  for (const { name, center, radius, bone } of regions[index]) {
    if (name === 'body') continue
    const joint = actor.userData.parts[bone]
    const mark = new T.Mesh(sphere, name === 'visor' ? plate : weak)
    mark.scale.set(...radius)
    mark.position.set(...center).sub(joint.userData.rest)
    mark.renderOrder = name === 'visor' ? 102 : 101
    joint.add(mark)
    marks.push(mark)
  }
}
function showZones(on) {
  buttonLight('#zones', on)
  const text = el('#targets')
  text.hidden = !on
  const names = ['Head', 'Head', 'Head + bile sacs', 'Head', 'Head + jaw', 'Helmet + visor']
  text.textContent = names[index] + ' · ' + multiplier('head', index === 5) + '×'
  const actor = view.actors.get(state.players[1].id)
  for (const mark of actor?.userData.regions || []) mark.visible = on
  if (on) highlight(actor)
}

function reset() {
  pitch = 0
  zoom = 1
  turn = -0.51
  mode = 0
  el('#motion').textContent = actions[0]
}

function buttonLight(selector, on) {
  el(selector).setAttribute('aria-pressed', on)
}
function power(on) {
  buttonLight('#power', on)
  energize(map, [0, on ? 2 : 0, 0, 0, 0], [0, on ? 0 : 1, 0, 0, 0])
}

function select(i) {
  reset()
  index = i
  const marine = i === 5
  const info = marine ? kits[0] : brood[i]
  const target = {
    ...camera,
    t: marine ? 0 : 1,
    k: marine ? 0 : i,
    id: 21 + i,
    hp: info.hp,
    max: info.hp,
    vision: false,
    pitch: 0,
    x: -2.04,
    z: i === 4 ? -4.46 : -6.41,
    y: i === 3 ? 0.26 : 0,
  }
  state.players = [camera, target]
  showZones(el('#zones').getAttribute('aria-pressed') === 'true')
  camera.z = [-8.69, -9.58, -9.58, -9.78, -10.918, -9.39][i]
  for (const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-pressed', button.dataset.index === String(i))
  el('#team').textContent = marine ? 'Vanguard' : 'Brood'
  el('#scale').textContent = (body[i]?.height ?? 1.94).toFixed(2) + ' m'
  el('#health').textContent = info.hp + ' HP'
  el('#ability').textContent = info.skill || info.name
  el('#module').hidden = !marine
  el('#module').textContent = utilities[0].skill
  history.replaceState(null, '', '#' + names[i].toLowerCase())
}

function init() {
  for (const [j, i] of [5, 0, 1, 2, 3, 4].entries()) {
    const b = document.createElement('button')
    b.innerHTML = '<small>0' + (j + 1) + '</small>' + names[i]
    b.dataset.index = i
    b.onclick = () => select(i)
    el('nav').append(b)
  }
  const chosen = names.findIndex((n) => n.toLowerCase() === location.hash.slice(1))
  select(chosen < 0 ? 5 : chosen)
  power(true)
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, turn, pitch }
  }
  canvas.onlostpointercapture = () => {
    drag = null
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    turn = drag.turn + (e.clientX - drag.x) * 0.009
    pitch = clamp(drag.pitch + ((e.clientY - drag.y) * 0.00078) / zoom, -0.32, 0.35)
  }
  canvas.onwheel = (e) => {
    zoom = clamp(zoom * Math.exp(-0.001 * e.deltaY), 0.77, 3.1)
  }
  el('#module').onclick = () => {
    const q = state.players[1]
    q.u = (q.u + 1) % utilities.length
    el('#module').textContent = utilities[q.u].skill
    turn = -2.95
  }
  el('#lamp').onclick = () => buttonLight('#lamp', (camera.vision = !camera.vision))
  el('#zones').onclick = () => showZones(el('#zones').getAttribute('aria-pressed') !== 'true')
  el('#power').onclick = () => power(el('#power').getAttribute('aria-pressed') !== 'true')
  el('#motion').onclick = () => {
    mode = (mode + 1) % (index === 5 ? 3 : actions.length)
    attackStart = state.time
    el('#motion').textContent = actions[mode]
  }
  el('#reset').onclick = () => {
    showZones(false)
    select(index)
    power(true)
    camera.vision = true
    buttonLight('#lamp', true)
  }
  window.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') turn -= 0.25
    if (e.key === 'ArrowRight') turn += 0.25
    if (e.key === 'Escape') el('#reset').click()
  }
}

let last
function frame(now) {
  const dt = Math.min(0.05, (now - (last ?? now - 16)) / 1000)
  last = now
  const q = state.players[1]
  state.time += dt
  // Slow each attack to one second, alternating sides between takes.
  const elapsed = state.time - attackStart
  q.swing =
    mode === 3
      ? Math.max(0, 1 - (elapsed % 1.3)) * brood[index].delay * (Math.floor(elapsed / 1.3) % 2 ? -1 : 1)
      : 0
  q.yaw = turn
  q.walk = mode === 1 ? 4.3 : 0
  q.crouch = +(mode === 2)
  q.ground = index !== 3 || mode !== 1
  q.vx = q.walk * Math.sin(turn)
  q.vz = -q.walk * Math.cos(turn)
  const aspect = innerWidth / innerHeight
  prefs.fov = Math.min(
    102,
    ([34, 47, 45, 49, 59, 50][index] * Math.max(1, (index === 3 ? 1.81 : 1.14) / aspect)) / zoom,
  )
  camera.pitch = [-0.488, -0.245, -0.252, -0.117, 0.015, -0.206][index] + pitch
  view.draw(state, camera, false, prefs, dt, state.time, false)
  if (!el('#targets').hidden) highlight(view.actors.get(q.id))
  el('#loading').hidden = true
  requestAnimationFrame(frame)
}

try {
  const { View } = await import('./render.js')
  view = new View(canvas, map)
  view.hands.render = () => {}
  init()
  frame(performance.now())
} catch (error) {
  el('#loading').textContent = error.message
  console.error(error)
}
