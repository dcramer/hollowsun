// A local field-manual scene. Use live models, equipment sockets, animation,
// room lights and the player's lamp without entering a multiplayer slot.
import { arena, body, brood, kits, utilities } from './world.js'
import { energize } from './power.js'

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
const actions = ['Idle', 'Run', 'Crouch']
let index = 5,
  turn = -0.51,
  zoom = 1,
  pitch = 0,
  mode = 0,
  drag,
  view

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
  el('#power').onclick = () => power(el('#power').getAttribute('aria-pressed') !== 'true')
  el('#motion').onclick = () => {
    mode = (mode + 1) % actions.length
    el('#motion').textContent = actions[mode]
  }
  el('#reset').onclick = () => {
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
