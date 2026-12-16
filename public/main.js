import { titleScene } from './title.js'
import { $, icon, esc, time } from './icons.js'
import {
  teamSize,
  utilities,
  kits,
  brood,
  branches,
  plan,
  researchError,
  roster,
  startingLumen,
  quote,
  growth,
  armoryNear,
  dist,
  upgrades,
  gearError,
  personalIncome,
  teams,
  arena,
  roundTime,
} from './world.js'
import { sound, volume } from './audio.js'
import { defaultSteps } from './acoustics.js'
import { reportTable, saveReport } from './report.js'
import { destination, lookup } from './servers.js'
const initial = {
  name: 'Nomad-' + (10 + Math.floor(Math.random() * 90)),
  sensitivity: 1,
  volume: 0.65,
  music: 0.72,
  steps: defaultSteps,
  fov: 79,
  muted: false,
  quality: 1,
  shake: true,
}
export const prefs = { ...initial, ...JSON.parse(localStorage.getItem('hollow-sun') || '{}') }
let game, back, toastTimer
const display = $('#overlay'),
  panel = $('#panel')
export function toast(msg, ms = 2300) {
  const el = $('#toast')
  el.textContent = msg
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.hidden = true), ms)
}
function save() {
  localStorage.setItem('hollow-sun', JSON.stringify(prefs))
  $('#username').textContent = prefs.name
  $('#sound').innerHTML = icon(prefs.muted ? 'muted' : 'sound')
}
function updateVolume() {
  volume(prefs.muted ? 0 : prefs.volume, prefs.music, prefs.steps)
}
save()
document.querySelectorAll('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)))
titleScene()
document.addEventListener('pointerdown', updateVolume, { once: true })
document.addEventListener('pointerover', (e) => {
  if (e.target.matches('nav button')) sound.hover()
})
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) sound.click()
})
$('#profile').onclick = () => {
  modal(
    'Callsign',
    '<input type="text" maxlength="18" id="name"><div class="actions row">' +
      button('apply', 'Save callsign', true) +
      '</div>',
  )
  const name = $('#name')
  name.value = prefs.name
  name.select()
  $('#apply').onclick = () => {
    prefs.name = name.value.trim().replace(/[<>]/g, '') || initial.name
    save()
    close()
  }
  name.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      $('#apply').click()
    }
  }
}
$('#sound').onclick = () => {
  prefs.muted = !prefs.muted
  updateVolume()
  save()
}
$('#screen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    toast('Fullscreen unavailable')
  }
}
$('#quick').onclick = () => join({ code: 'front', team: -1 })
$('#browse').onclick = browse
$('#guide').onclick = manual
$('#config').onclick = settings
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (!display.hidden) back?.()
    else if (game) game.escape()
  }
  if (
    e.code === 'Enter' &&
    !e.defaultPrevented &&
    !game &&
    display.hidden &&
    document.activeElement === document.body
  )
    $('#quick').click()
})
function close() {
  back = null
  display.hidden = true
  panel.innerHTML = ''
}
export function closeFactionMenu() {
  if (!display.hidden && !panel.classList.contains('report')) close()
}
function modal(title, content, prev = game ? pause : close, wide = false) {
  panel.className = wide ? 'wide' : ''
  display.hidden = false
  back = prev
  panel.innerHTML =
    '<div class="panelhead row"><div><div class="eyebrow">The Hollow Sun &nbsp; • &nbsp; ' +
    (game ? 'In match' : 'Multiplayer') +
    '</div><h2>' +
    title +
    '</h2></div>' +
    (prev ? '<button class="close" aria-label="Close">' + icon('close') + '</button>' : '') +
    '</div>' +
    content
  if (prev) $('#panel .close').onclick = prev
  panel.scrollTop = 0
}
function button(id, label, hot = false) {
  return '<button id="' + id + '" class="btn ' + (hot ? 'hot' : '') + '">' + label + '</button>'
}
function settings() {
  const sliders = [
    ['sensitivity', 'Look sensitivity', 0.1, 3, 0.1],
    ['volume', 'Master volume', 0, 1, 0.05],
    ['music', 'Music', 0, 1, 0.05],
    ['steps', 'Your footsteps', 0, 1, 0.05],
    ['fov', 'Field of view', 60, 105, 1],
    ['quality', 'Render scale', 0.5, 1.5, 0.1],
  ]
  modal(
    'Settings',
    sliders
      .map(
        ([key, name, min, max, step]) =>
          '<label class="option">' +
          name +
          '<div class="row"><input type="range" id="' +
          key +
          '" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '" value="' +
          prefs[key] +
          '"><output>' +
          prefs[key] +
          '</output></div></label>',
      )
      .join('') +
      '<label class="option">Camera motion<input id="shake" type="checkbox" ' +
      (prefs.shake ? 'checked' : '') +
      '></label><div class="actions row">' +
      button('reset', 'Reset') +
      button('done', 'Done', true) +
      '</div>',
  )
  for (const [key] of sliders)
    $('#' + key).oninput = (e) => {
      prefs[key] = +e.target.value
      e.target.nextElementSibling.value = prefs[key]
      if (key === 'volume') {
        prefs.muted = false
      }
      if (key === 'volume' || key === 'music' || key === 'steps') updateVolume()
      save()
    }
  $('#shake').onchange = (e) => {
    prefs.shake = e.target.checked
    save()
  }
  $('#done').onclick = back
  $('#reset').onclick = () => {
    Object.assign(prefs, { ...initial, name: prefs.name })
    save()
    updateVolume()
    settings()
  }
}
function manual() {
  const keys = [
    ['Run · Quiet walk · Jump', 'WASD · SHIFT · SPACE'],
    ['Crouch · Hold', 'X or CTRL'],
    ['Fire · Sights · Reload', 'LMB · RMB · R'],
    ['Flashlight · Echolocation', 'F'],
    ['Place cover · Confirm · Cancel', 'V · LMB · RMB'],
    ['Ability · Repair or build · Gear', 'Q · E · B'],
    ['Command · Research', 'G · T'],
    ['Armory or evolve · Map · Score', 'L · C · TAB'],
    ['Request help · Acknowledge', 'H · Y'],
    ['Team chat · Menu', 'ENTER · ESC'],
  ]
  modal(
    'Field manual',
    (game ? '' : '<a class="inspect" href="/inspect.html">Inspect the Vanguard and Brood in 3D ↗</a>') +
      '<div class="grid"><div><h3>The Hollow Sun</h3><p>Kestrel Station promised clean fusion power. The first drilling crew brought back a colony. Corporate sent the Vanguard to recover its investment. Destroy the enemy core or hive before time expires. At 24 minutes, the healthier base wins, then total time producing lumen breaks a tie.</p><h3>Claim the light</h3><p>Hold a well for five seconds. Only working rigs earn personal income. Vanguard start in Dock A or Uplink. Brood start in Dock B or Med Lab. Secure Freight (D) or Launch (E) first. Scout both possible enemy starts. Ask your commander to build a Drill or Root on it. Hold E up close to speed construction or repair. Drills light 13 m of open passages. Roots spread living shadow the same distance. On veined ground the Brood regenerate 6 extra HP per second out of combat. Hidden Skitters ready their pounce in 0.6 seconds. Foundry or Spore farm extends this to 25 m. Break a rig to reclaim the well. A damaged Drill flickers below half integrity. Destroy it for eleven seconds of darkness. As a Skitter, hold Space and move up the wall beneath a striped ventilation hatch. Crawl through the dark, then drop from the far lip. Larger bodies cannot follow.</p><h3>Field controls</h3>' +
      keys.map(([a, b]) => '<div class="keyrow">' + a + '<kbd>' + b + '</kbd></div>').join('') +
      '</div><div><h3>Take command</h3><p>Press G for the overhead view. Hold C in the field to glance at scouted routes. Hold Shift to walk softly, or crouch to move even more quietly. Running carries farther for both teams. Vanguard flashlight beams expose still creatures and give away the bearer. Watch for swinging lights. Crouch as you move through darkness or wait in shadow to drop off enemy charts. A Skitter can hide for one second, then pounce with Q and land a double-damage opener. Toggle echolocation to sense shapes and warm bodies in pulses. The hull blocks the echo. Vanguard refill at the core, gates and Armories. Restore grants one spare magazine. V previews a barricade or bone reef. Place it for four personal lumen. Your third replaces the oldest. Hold E to build or repair. Your combat unit continues on autopilot. Allies and structures reveal nearby enemies in sight. Keep scouts on the vents. Drag a box to select allies, then right-click to issue an order for 28 seconds. Shift + Z, X or V saves a squad. Press its letter to recall it. Without a selection, orders go to everyone. On touch, use the Order tool.</p><p>Spend team lumen on extraction, forward spawns or defenses. Each rig feeds both budgets. Build defenses, forward spawns and healing stations within 21 m of an active rig or base. Destroy the rig to cut off its outpost. Retake the well and restore extraction to bring an outpost back. Press T for research. Invest in attack or armor and hold two active wells to bypass most shield resistance. Scroll to zoom and middle-drag to pan. AI spends while command is vacant.</p><h3>Sun fragments</h3><p>Each working rig adds one unit of pressure per second. At 840 and 1,900 pressure, new passages open and a fragment falls at Coolant, then at Biosphere. Carry one home in 83 seconds to earn 70 team lumen, 5 each and up to 16 seconds of research. Carriers are slower, visible to everyone and drop it on death. In the last three minutes both shields collapse.</p><h3>Equipment and evolution</h3><p>Every life starts free. Vanguard arrive with Vesper and Jet dash. Press E within 4.5 m of an active Armory to equip. Use L if there is repair work nearby. Commanders can build more Armories near powered wells. Brood hatch as Skitters. Choose an evolution on open ground outside a vent. During growth you cannot move or attack. Ask a teammate to guard you.</p><p>Press L for equipment or forms and B for specializations. Take five seconds without damage first. You can buy one specialization each life. Death loses equipped purchases and any form still growing. Savings carry over.</p>' +
      [...kits, ...utilities.map((u) => ({ ...u, name: u.skill })), ...brood]
        .map((k) => '<p><em>' + k.name + '</em> &nbsp; ' + k.desc + '</p>')
        .join('') +
      '</div></div>',
    game ? pause : close,
    true,
  )
}
async function status() {
  if (game) return
  const start = performance.now()
  try {
    const r = await fetch('/rooms')
    if (!r.ok) throw Error()
    $('#latency').textContent = Math.max(1, Math.round(performance.now() - start)) + ' MS'
    $('#online').textContent = 'Online'
    $('#online').classList.add('live')
    return r.json()
  } catch {
    $('#latency').textContent = '— MS'
    $('#online').textContent = 'Offline'
    $('#online').classList.remove('live')
  }
}
status()
setInterval(status, 10000)
async function browse() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  modal(
    'Match browser',
    '<div class="serverLine"><small>' +
      (local ? 'Local server' : 'Connected server') +
      '</small><strong>' +
      esc(location.host) +
      '</strong></div>' +
      '<div id="rooms"><small>Looking for matches…</small></div>' +
      (local ? '<small>To host on your network, run <b>npm run host</b> in the game folder.</small>' : '') +
      '<div class="row actions">' +
      button('direct', 'Join by IP') +
      button('enter', 'Join by code') +
      button('create', icon('add') + 'Private match', true) +
      '</div>',
  )
  $('#direct').onclick = direct
  $('#enter').onclick = enter
  $('#create').onclick = create
  const rooms = await status()
  if (!$('#rooms')) return
  if (!rooms) {
    $('#rooms').textContent = 'Server unavailable'
    return
  }
  $('#rooms').innerHTML =
    rooms
      .map(
        (r) =>
          '<button class="room"><b>' +
          r.size +
          'v' +
          r.size +
          '</b><span>' +
          'Frontline' +
          '<small>' +
          arena(r.size).name +
          ' &nbsp; / &nbsp; ' +
          (r.counts[0] + r.counts[1] ? time(roundTime - r.time) + ' left' : 'Fresh match') +
          '</small></span><span>' +
          r.counts.reduce((a, b) => a + b) +
          ' / ' +
          r.size * 2 +
          '<small>Players</small></span>' +
          icon('next') +
          '</button>',
      )
      .join('') + '<p>AI fills open slots and steps aside when players join.</p>'
  document.querySelectorAll('.room').forEach((el, i) => (el.onclick = () => deploy(rooms[i])))
}
function create() {
  modal(
    'Private match',
    `<p>5 vs 5 &nbsp; / &nbsp; Kestrel Station</p>
     <label class="option">Fill empty slots with AI<input type="checkbox" id="bots" checked></label>
     <label class="option">Swap sides after round one<input type="checkbox" id="sideSwap"></label>
     <label class="option">Ready check before each round<input type="checkbox" id="readyCheck" checked></label>
     <p id="startRule"></p><div class="actions row">` +
      button('continue', 'Continue', true) +
      '</div>',
    browse,
  )
  const rule = () => {
    $('#startRule').textContent = $('#sideSwap').checked
      ? 'Switch factions for a second round with the same starting bays. Both rounds start with a ready check.'
      : !$('#readyCheck').checked
        ? 'Start immediately. Players can join the match in progress.'
        : $('#bots').checked
          ? 'Invite friends before you ready up. AI fills open seats when everyone is ready.'
          : 'Wait for five players on each side. The countdown starts when all ten are ready.'
  }
  const ready = $('#readyCheck')
  let previous = ready.checked
  $('#sideSwap').onchange = () => {
    if (!ready.disabled) previous = ready.checked
    ready.disabled = $('#sideSwap').checked
    ready.checked = ready.disabled || previous
    rule()
  }
  $('#bots').onchange = $('#readyCheck').onchange = rule
  rule()
  $('#continue').onclick = () =>
    deploy({
      create: true,
      code: Array.from(
        crypto.getRandomValues(new Uint8Array(6)),
        (v) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v % 32],
      ).join(''),
      size: teamSize,
      bots: $('#bots').checked,
      readyCheck: $('#readyCheck').checked,
      sideSwap: $('#sideSwap').checked,
      counts: [0, 0],
    })
}
function direct() {
  const controller = new AbortController()
  modal(
    'Join by IP',
    `<form id="directForm">
       <label for="address">Server IP or invite link</label>
       <input type="text" id="address" placeholder="192.168.1.42:3000" autocomplete="off" spellcheck="false" required>
       <label for="roomCode">Room code <small>Optional</small></label>
       <input type="text" id="roomCode" placeholder="Frontline" maxlength="6" autocomplete="off" spellcheck="false">
       <p id="connectionStatus" role="status">Leave the code blank for Frontline or paste a private invite above. Default port is 3000.</p>
       <div class="actions row"><button class="btn hot" id="connect">Find match</button></div>
     </form>`,
    () => {
      controller.abort()
      browse()
    },
  )
  const form = $('#directForm'),
    address = $('#address'),
    code = $('#roomCode'),
    message = $('#connectionStatus')
  address.focus()
  form.onsubmit = async (event) => {
    event.preventDefault()
    const button = $('#connect')
    if (button.disabled) return
    button.disabled = address.readOnly = code.readOnly = true
    message.classList.remove('failure')
    try {
      const target = destination(address.value, code.value)
      message.textContent = 'Checking ' + new URL(target.origin).host + '…'
      const room = await lookup(target, controller.signal)
      if (form.isConnected) deploy(room)
    } catch (e) {
      if (!form.isConnected) return
      message.classList.add('failure')
      message.textContent = e.message
      button.disabled = address.readOnly = code.readOnly = false
      address.focus()
    }
  }
}
function enter() {
  modal(
    'Join by code',
    '<input type="text" id="code" placeholder="Room code" maxlength="6"><div class="actions row">' +
      button('find', 'Find match', true) +
      '</div>',
    browse,
  )
  $('#code').focus()
  $('#code').onkeydown = (e) => {
    if (e.key === 'Enter') $('#find').click()
  }
  $('#find').onclick = () => find($('#code').value.trim().toUpperCase())
}
async function find(code) {
  try {
    const r = await fetch('/rooms?code=' + encodeURIComponent(code)).then((r) => r.json())
    if (!r || !r.code) throw Error()
    deploy(r)
  } catch {
    toast('Match unavailable')
  }
}
function select(id, labels, defaultIndex) {
  const els = [...document.querySelectorAll('#' + id + ' button')]
  let index = defaultIndex
  els.forEach(
    (el, i) =>
      (el.onclick = () => {
        index = i
        els.forEach((b, j) => b.classList.toggle('active', i === j))
        labels?.(i)
      }),
  )
  els[index].onclick()
  return () => index
}
const priceTag = (n) => (n ? n + ' ϟ' : 'Free')
// The same texture plates that are registered on the field meshes.
const portraits = [
  ['swarm', 1254, 1254, [0, 0, 626, 584]],
  ['swarm', 1254, 1254, [627, 0, 627, 574]],
  ['swarm', 1254, 1254, [0, 590, 610, 664]],
  ['luna', 1774, 887, [0, 0, 1774, 887]],
  ['swarm', 1254, 1254, [610, 574, 644, 680]],
  ['eva', 1536, 1024, [0, 0, 519, 1024]],
]
function illustration([art, width, height, bounds]) {
  return `<svg aria-hidden="true" viewBox="0 0 ${bounds[2]} ${bounds[3]}"><svg width="${bounds[2]}" height="${bounds[3]}" viewBox="${bounds.join(' ')}" overflow="hidden"><image href="/art/${art}.png" width="${width}" height="${height}"/></svg></svg>`
}
function suits(t = 0) {
  const list = roster(t)
  const tiles = list
    .map((kit, i) => {
      const artwork = t ? portraits[i] : ['rack', 860, 1290, [0, i * 258, 860, 258]]
      const image = `<span class="kitart ${t ? 'caste' : 'gun'}">${illustration(artwork)}</span>`
      return '<button>' + image + kit.name + '<small>' + priceTag(kit.price) + '</small></button>'
    })
    .join('')
  const modules = t
    ? ''
    : '<small>Utility &nbsp; / &nbsp; Q</small><div class="pick" id="utilities">' +
      utilities
        .map((v) => '<button>' + v.skill + '<small>' + priceTag(v.price) + '</small></button>')
        .join('') +
      '</div><p id="utility"></p>'
  return (
    '<small>' +
    (t ? 'Brood  ·  Choose a form' : 'Vanguard  ·  125 HP  /  Primary') +
    '</small><div class="pick" id="suits">' +
    tiles +
    '</div><p id="desc"></p>' +
    modules
  )
}
function selectedUtility() {
  return Math.max(
    0,
    [...panel.querySelectorAll('#utilities button')].findIndex((el) => el.classList.contains('active')),
  )
}
function suitPicker(t) {
  const p = game.p
  if (!t) {
    select(
      'utilities',
      (i) => {
        const item = utilities[i]
        $('#utility').textContent = item.desc + '  ·  ' + item.cd + 's cooldown'
        updateLoadout(t)
      },
      p.u,
    )
  }
  select(
    'suits',
    (i) => {
      const kit = roster(t)[i]
      const detail = t
        ? ['Scout', 'Raider', 'Builder', 'Flier', 'Siege'][i] + '  ·  ' + kit.hp + ' HP  ·  Q  ' + kit.skill
        : kit.gear + '  ·  ' + kit.mag + ' + ' + kit.reserve + '  ·  ' + Math.round(60 / kit.delay) + ' RPM'
      $('#desc').innerHTML = '<em>' + detail + '</em> &nbsp; ' + kit.desc
      updateLoadout(t)
    },
    p.k,
  )
}
function selection() {
  const k = [...panel.querySelectorAll('#suits button')].findIndex((b) => b.classList.contains('active'))
  return { k, u: selectedUtility() }
}
export function updateLoadout(t = game?.p.t) {
  if (!$('#price')) return
  if (!game.p.hp || game.p.morph) return resume()
  const { k, u } = selection()
  if (k < 0) return
  const { p, state, map } = game
  const team = state.teams[t]
  const { cost, error } = quote(p, team, k, u, state.buildings, map)
  for (const [selector, list, held] of [
    ['#suits', roster(t), p.k],
    ['#utilities', utilities, p.u],
  ]) {
    panel.querySelectorAll(selector + ' button').forEach((btn, i) => {
      const item = list[i]
      const locked = item.needs && !team[item.needs]
      const note = locked ? 'Locked · ' : i === held ? (t ? 'Current · ' : 'Held · ') : ''
      const tag = note + priceTag(item.price)
      const label = btn.querySelector('small')
      if (label.textContent !== tag) label.textContent = tag
      btn.classList.toggle('locked', !!locked)
      btn.title = locked ? 'Requires ' + plan(t)[item.needs].name : item.desc
    })
  }
  const current = k === p.k && u === p.u
  const confirm = $('#equip')
  confirm.disabled = !!error || current
  confirm.textContent = current
    ? t
      ? 'Current form'
      : 'Equipped'
    : (t ? 'Evolve' : 'Equip') + ' · ' + priceTag(cost)
  confirm.dataset.cost = String(cost)
  const income = personalIncome(team.rigs)
  const remaining = cost - p.lumen
  const reason = error.startsWith('Needs ')
    ? 'Short ' + remaining + (income ? ' · ≈' + Math.ceil(remaining / income) + 's' : ' · Build a rig')
    : error
  $('#price').textContent =
    p.lumen + ' ϟ  /  ' + (reason || (current ? 'Personal lumen' : p.lumen - cost + ' left'))
  const hint = $('#kitHint')
  if (t)
    hint.textContent = current
      ? 'Find a sheltered spot on open ground. Death during growth costs the new form.'
      : 'Growth takes ' + growth[k] + 's. You cannot move or attack. Payment is immediate.'
  else if (armoryNear(p, state.buildings, map))
    hint.textContent = 'Armory online · Pay only for changed slots. Equipment lasts one life.'
  else {
    const nearest = Math.min(
      ...state.buildings
        .filter((b) => b.kind === 'well' && !b.t && b.hp && !b.offline && !b.build)
        .map((b) => dist(p, b)),
    )
    hint.textContent = Number.isFinite(nearest)
      ? 'Nearest Armory · ' + Math.ceil(nearest) + ' m. Approach the station to equip.'
      : 'No active Armory. Ask your commander to build one.'
  }
}
export function lab() {
  const t = game.p.t,
    tree = plan(t)
  const card = (key) => {
    const node = tree[key]
    return (
      '<button class="project" data-project="' +
      key +
      '"><span>' +
      node.name +
      '</span><b>' +
      node.cost +
      ' ϟ  ·  ' +
      node.seconds +
      's</b><p>' +
      node.desc +
      (key === 'tracking' ? ' Needs one well.' : '') +
      '</p><small></small></button>'
    )
  }
  const headings = t ? ['Predation', 'Metamorphosis', 'Colony'] : ['Ballistics', 'Bastion', 'Logistics']
  modal(
    t ? 'Brood mutations' : 'Vanguard research',
    '<div class="row treasury"><strong id="treasury"></strong><small id="queue"></small></div><div class="branches">' +
      branches
        .map((keys, i) => '<section><h3>' + headings[i] + '</h3>' + keys.map(card).join('') + '</section>')
        .join('') +
      '</div>' +
      '<div class="fieldProjects">' +
      card('tracking') +
      card('breach') +
      '</div>' +
      '<div class="row actions"><small id="labhelp"></small>' +
      button('backLab', 'Return') +
      '</div>',
    resume,
    true,
  )
  panel.classList.add('lab')
  for (const btn of panel.querySelectorAll('[data-project]'))
    btn.onclick = () => {
      if (game.comm) game.send({ type: 'act', kind: btn.dataset.project, x: 0, z: 0 })
    }
  $('#backLab').onclick = resume
  updateLab()
}
export function updateLab() {
  if (!$('#treasury')) return
  const { p, state, comm } = game,
    team = state.teams[p.t],
    tree = plan(p.t)
  const job = team.project
  $('#treasury').textContent = Math.floor(team.funds) + ' ϟ  ·  ' + team.rigs + ' / 5 wells'
  $('#queue').textContent = job
    ? tree[job.kind].name + '  ·  ' + Math.ceil(job.left) + 's left'
    : comm
      ? 'Choose one project'
      : 'Only the commander can start research'
  $('#labhelp').textContent = 'Top projects open both choices below. Equipment costs personal lumen.'
  for (const btn of panel.querySelectorAll('[data-project]')) {
    const key = btn.dataset.project,
      price = tree[key].cost
    const busy = job?.kind === key,
      owned = !!team[key]
    const err =
      researchError(team, key) || (price > team.funds ? 'Need ' + Math.ceil(price - team.funds) + ' ϟ' : '')
    btn.disabled = !!err || !comm
    btn.classList.toggle('online', owned)
    btn.classList.toggle('building', busy)
    btn.style.setProperty('--progress', busy ? 100 - (100 * job.left) / tree[key].seconds + '%' : '0%')
    btn.querySelector('small').textContent = owned
      ? '◆  Active'
      : busy
        ? 'Researching  ·  ' + Math.ceil(job.left) + 's'
        : err || (comm ? 'Start · ' + Math.floor(team.funds - price) + ' ϟ left' : 'Available')
  }
}
function deploy(r) {
  // Start loading meshes while the player chooses a side.
  import('./battle.js').catch(() => {})
  modal(
    arena(r.size).name + ' &nbsp; ' + r.size + 'v' + r.size,
    '<small>Faction &nbsp; // &nbsp; ' +
      esc(r.code) +
      (r.origin ? ' &nbsp; // &nbsp; ' + esc(new URL(r.origin).host) : '') +
      (r.sideSwap ? ' &nbsp; // &nbsp; Side swap · Round ' + ((r.round || 1) % 2 ? 1 : 2) + ' of 2' : '') +
      '</small><div class="pick" id="teams"><button>Auto</button>' +
      teams
        .map((t, i) => '<button>' + t + '<small>' + r.counts[i] + ' / ' + r.size + '</small></button>')
        .join('') +
      '</div>' +
      '<div id="brief"></div>' +
      '<label class="option">Take command if available<input id="leader" type="checkbox"></label><div class="actions row">' +
      '<small>Free deployment · ' +
      startingLumen +
      ' personal lumen</small>' +
      button('join', r.readyCheck || r.waiting ? 'Join lobby' : 'Deploy', true) +
      '</div>',
    browse,
    true,
  )
  const team = select(
    'teams',
    (index) => {
      const t = index ? index - 1 : +(r.counts[0] > r.counts[1])
      const text = t
        ? 'Climb the walls. Hunt from shadow. Secure Launch, then spend lumen to evolve on sheltered ground.'
        : 'Sweep dark decks with your flashlight. Secure Freight, then spend lumen on equipment at the Armory.'
      $('#brief').innerHTML =
        illustration(portraits[t ? 0 : 5]) +
        '<div><small>' +
        teams[t] +
        ' · ' +
        (t ? '105' : '125') +
        ' HP</small><h3>' +
        (t ? 'Skitter' : 'Vesper + Jet dash') +
        '</h3><p>' +
        text +
        '</p></div>'
    },
    0,
  )
  $('#join').onclick = () => join({ ...r, team: team() - 1, command: $('#leader').checked })
}
export function loadout() {
  const { t } = game.p
  modal(
    t ? 'Evolution' : 'Armory',
    suits(t) +
      '<small id="kitHint"></small><div class="actions row"><small id="price"></small>' +
      button('passives', t ? 'Traits' : 'Upgrades') +
      button('equip', t ? 'Evolve' : 'Equip', true) +
      '</div>',
    resume,
    true,
  )
  suitPicker(t)
  $('#passives').onclick = shop
  $('#equip').onclick = () => {
    game.send({ type: 'kit', ...selection(), cost: Number($('#equip').dataset.cost) })
    resume()
  }
}
export function shop() {
  const t = game.p.t
  modal(
    t ? 'Traits' : 'Armory upgrades',
    '<div class="row wallet"><b id="wallet"></b><small id="earning"></small></div><p>' +
      (t ? 'Adapt in the field' : 'Equip at an active Armory') +
      ' after five seconds out of combat. One per life. Death removes it.</p>' +
      Object.entries(upgrades[t])
        .map(
          ([key, item], i) =>
            '<button class="gear" data-gear="' +
            key +
            '">' +
            icon(['storm', 'power', 'breach'][i]) +
            '<span>' +
            item.name +
            '<p>' +
            item.desc +
            '</p></span><small>' +
            item.cost +
            ' ϟ</small></button><small class="reason"></small>',
        )
        .join('') +
      '<div class="row actions">' +
      button('bodyKit', t ? 'Forms' : 'Equipment') +
      button('return', 'Back to field') +
      '</div>',
    resume,
  )
  for (const b of panel.querySelectorAll('[data-gear]')) {
    b.onclick = () => {
      game.send({ type: 'buy', gear: b.dataset.gear })
      resume()
    }
  }
  $('#bodyKit').onclick = loadout
  $('#return').onclick = resume
  updateShop()
}
export function updateShop() {
  if (!$('#wallet') || !game?.p) return
  if (!game.p.hp || game.p.morph) return resume()
  const { p, state } = game,
    team = state.teams[p.t]
  $('#wallet').textContent = p.lumen + ' / 60 LUMEN'
  $('#earning').textContent = '+' + personalIncome(team.rigs).toFixed(2) + ' / s  •  ' + team.rigs + ' online'
  for (const b of panel.querySelectorAll('[data-gear]')) {
    const key = b.dataset.gear
    const err = gearError(p, team, state.buildings, upgrades[p.t][key], game.map)
    b.disabled = !!err
    b.classList.toggle('equipped', p.gear === key)
    b.nextElementSibling.textContent = p.gear === key ? 'Equipped' : err
  }
}
export async function copyInvite() {
  const link = game.origin + '/?room=' + encodeURIComponent(game.info.code)
  try {
    await navigator.clipboard.writeText(link)
    toast('Invite link copied')
  } catch {
    window.prompt('Invite link', link)
  }
}
export function review() {
  const reports = game.reports
  if (!reports) return
  const paired = game.info.sideSwap
  const firstSide = paired ? game.p.t ^ ((game.state.round - reports[0].round) % 2) : game.p.t
  modal(
    reports.length > 1 ? 'Side swap report' : 'Round report',
    reportTable(reports, firstSide, paired) +
      '<div class="actions row">' +
      button('exportReport', 'Save JSON') +
      button('dismissReport', game.state.lobby ? 'Back to lobby' : 'Close', true) +
      '</div>',
    resume,
    true,
  )
  panel.classList.add('report')
  $('#exportReport').onclick = () => saveReport(reports, firstSide, paired)
  $('#dismissReport').onclick = resume
}
export function pause() {
  const code = game.info.code
  modal(
    'In match',
    '<small>' +
      arena(game.info.size).name +
      ' &nbsp; // &nbsp; ' +
      game.info.size +
      'v' +
      game.info.size +
      ' &nbsp; // &nbsp; ' +
      code +
      '</small><div class="option">' +
      (game.reports ? button('review', 'Last report') : '<span>Match in progress</span>') +
      button('invite', icon('copy') + 'Invite link') +
      '</div><div class="pick"><button id="outfit">' +
      (game.p.t ? 'Evolve' : 'Armory') +
      '</button><button id="shop">' +
      (game.p.t ? 'Traits' : 'Upgrades') +
      '</button><button id="techs">Research</button><button id="manual">Manual</button><button id="options">Settings</button></div><div class="row actions">' +
      button('exit', 'Leave match') +
      button('resume', 'Resume', true) +
      '</div>',
    resume,
  )
  $('#invite').onclick = copyInvite
  if ($('#review')) $('#review').onclick = review
  $('#exit').onclick = () => leave()
  $('#options').onclick = settings
  $('#manual').onclick = manual
  $('#techs').onclick = lab
  $('#shop').disabled = $('#outfit').disabled = !game.p.hp || !!game.p.morph || !!game.state.lobby
  $('#techs').disabled = !!game.state.lobby
  $('#shop').onclick = shop
  $('#outfit').onclick = loadout
  $('#resume').onclick = resume
}
function resume() {
  close()
  game.resume()
}
function leave(error) {
  const old = game
  game = null
  old?.destroy()
  close()
  $('#battle').hidden = true
  $('#menu').hidden = false
  $('#toast').hidden = true
  if (error) toast(error, 4200)
  status()
}
let deploying = false
async function join(options) {
  if (game || deploying) return
  deploying = true
  let view
  save()
  updateVolume()
  sound.deploy()
  modal('Entering the station', '<small>Preparing the arena and lighting…</small>', null)
  try {
    const { Battle } = await import('./battle.js')
    view = await Battle.prepare(options)
    modal('Deploying…', '<small>Connecting to ' + esc(options.code) + '</small>', null)
    game = new Battle(
      view,
      { ...options, name: prefs.name },
      () => {
        close()
        $('#menu').hidden = true
        $('#battle').hidden = false
      },
      leave,
    )
  } catch (e) {
    console.error(e)
    view?.destroy()
    leave(
      /creating WebGL context|WebGL 2 unavailable/i.test(e.message)
        ? 'WebGL 2 unavailable • Check hardware acceleration'
        : 'Could not start game • ' + e.message,
    )
  } finally {
    deploying = false
  }
}
const invite = new URLSearchParams(location.search).get('room')
if (invite) {
  find(invite)
  history.replaceState(null, '', location.pathname)
}
