import { siteBoxes, workNear } from './fieldworks.js'
import { MouseLook } from './look.js'
import { Prediction } from './prediction.js'
import { socketURL } from './servers.js'
import { energize } from './power.js'
import { View } from './render.js'
import { HUD, tools } from './hud.js'
import {
  armoryNear,
  arena,
  setBases,
  setPassages,
  eyeHeight,
  spotted,
  clamp,
  dist,
  tech,
  upgrades,
  plan,
  teams,
} from './world.js'
import { $, icon, esc } from './icons.js'
import {
  prefs,
  toast,
  loadout,
  pause,
  shop,
  updateShop,
  lab,
  updateLab,
  updateLoadout,
  copyInvite,
  closeFactionMenu,
  review,
} from './main.js'
import { sound, atmosphere } from './audio.js'
import { footfall } from './acoustics.js'

function player([
  id,
  t,
  k,
  x,
  y,
  z,
  yaw,
  pitch,
  hp,
  max,
  ammo,
  reload,
  cd,
  shield,
  safe,
  dead,
  kills,
  deaths,
  caps,
  name,
  bot,
  order,
  form,
  seq,
  walk,
  vy,
  ground,
  dash,
  dx,
  dz,
  lumen,
  gear,
  lost,
  doubled,
  hurt,
  flight,
  slow,
  marked,
  carrying,
  deliveries,
  paid,
  cling,
  hidden,
  reserve,
  vision,
  u,
  morph,
  stalk,
  ambush,
  vx,
  vz,
  buffer,
  grace,
  crouch,
  aiming,
  purge,
  walking,
  cycle,
  swing,
  grip,
]) {
  return {
    id,
    t,
    k,
    x,
    y,
    z,
    yaw,
    pitch,
    hp,
    max,
    ammo,
    reload,
    cd,
    shield,
    safe,
    dead,
    kills,
    deaths,
    caps,
    name,
    bot,
    order,
    form,
    seq,
    walk,
    vy,
    ground,
    dash,
    dx,
    dz,
    lumen,
    gear,
    lost,
    doubled,
    hurt,
    flight,
    slow,
    marked,
    carrying,
    deliveries,
    paid,
    cling,
    hidden,
    reserve,
    vision,
    u,
    morph,
    stalk,
    ambush,
    vx,
    vz,
    buffer,
    grace,
    crouch,
    aiming,
    purge,
    walking,
    cycle,
    swing,
    grip,
  }
}
const screenPoint = (e) => ({ x: e.clientX, y: e.clientY })
const clock = () => performance.now() * 0.001
export class Battle {
  static async prepare(options) {
    const view = new View($('#world'), arena())
    try {
      await view.prepare(options)
      return view
    } catch (e) {
      view.destroy()
      throw e
    }
  }
  constructor(view, { origin = location.origin, ...options }, ready, leave) {
    this.origin = origin
    this.map = view.map
    this.view = view
    this.acoustics = atmosphere(this.map)
    this.stop = new AbortController()
    this.input = {}
    this.keys = new Set()
    this.mouse = new MouseLook()
    this.cursor = { x: innerWidth / 2, y: innerHeight / 2 }
    this.selected = []
    this.squads = [[], [], []]
    this.seq = 0
    this.motion = new Prediction()
    this.footsteps = new Map()
    this.feed = []
    this.canvas = $('#hud')
    this.hud = new HUD(this)
    this.touch = matchMedia('(pointer: coarse)').matches
    this.connect(options, ready, leave)
    this.timeout = setTimeout(() => leave('Connection timed out'), 15000)
  }
  connect(options, ready, leave) {
    const ws = (this.ws = new WebSocket(socketURL(this.origin)))
    ws.onopen = () => this.send({ type: 'join', gzip: typeof DecompressionStream === 'function', ...options })
    ws.onclose = (e) => {
      if (this.stop.signal.aborted || ws !== this.ws) return
      if (e.code === 1006 && this.info?.ticket && (this.attempts || 0) < 5) {
        this.clear()
        this.attempts = (this.attempts || 0) + 1
        toast('Connection lost • Rejoining ' + this.info.code + '…', 2400)
        clearTimeout(this.timeout)
        this.timeout = setTimeout(() => {
          this.connect({ code: this.info.code, ticket: this.info.ticket }, ready, leave)
          this.retryTimeout = setTimeout(() => {
            if (this.attempts) this.ws.close()
          }, 1750)
        }, 300 * this.attempts)
        return
      }
      if (!this.stop.signal.aborted) leave(e.reason || 'Disconnected from match')
    }
    // The server sends full states, so a slow tab can discard superseded frames.
    let latest = 0,
      applied = 0
    ws.onmessage = async (e) => {
      let m
      if (typeof e.data === 'string') m = JSON.parse(e.data)
      else {
        const id = ++latest
        const stream = e.data.stream().pipeThrough(new DecompressionStream('gzip'))
        m = await new Response(stream).json()
        if (this.stop.signal.aborted || id <= applied) return
        applied = id
      }
      if (ws !== this.ws || this.stop.signal.aborted) return
      if (m.type === 'welcome') {
        clearTimeout(this.retryTimeout)
        if (this.info) {
          this.info = m
          this.motion = new Prediction()
          this.attempts = 0
          this.resumed = true
          toast('Reconnected', 1800)
          return
        }
        this.info = m
        this.bind()
      } else if (m.type === 'notice') toast(m.text)
      else if (m.type === 'chat') this.chat(m)
      else if (m.type === 'pong') this.ping = Math.round((clock() - m.time) * 1000)
      else {
        this.update(m)
        if (!this.frame) {
          clearTimeout(this.timeout)
          ready()
          this.last = this.entered = clock()
          this.interval = setInterval(() => this.transmit(), 1000 / 30)
          this.pinger = setInterval(() => this.send({ type: 'ping', time: clock() }), 3000)
          this.frame = requestAnimationFrame(() => this.draw())
        }
      }
    }
  }
  send(data) {
    if (this.info?.sideSwap && this.state && data.type !== 'join') data.round = this.state.round
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(data))
  }
  destroy() {
    $('#staging').hidden = true
    this.stop.abort()
    this.acoustics.stop()
    cancelAnimationFrame(this.frame)
    this.ws.close(1000)
    clearTimeout(this.retryTimeout)
    clearTimeout(this.timeout)
    clearInterval(this.interval)
    clearInterval(this.pinger)
    this.view?.destroy()
    document.exitPointerLock?.()
    for (const el of ['#result', '#board', '#message', '#touch', '#comm']) $(el).hidden = true
    $('#chat').replaceChildren()
  }
  get locked() {
    return document.pointerLockElement === this.canvas
  }
  get paused() {
    return !$('#overlay').hidden
  }
  get typing() {
    return !$('#message').hidden
  }
  get free() {
    return !this.typing && !this.paused && !this.state?.end && !this.state?.lobby
  }
  clear() {
    if (this.view) this.view.placing = false
    this.mouse.reset()
    this.keys.clear()
    this.input = {}
    this.drag = null
    this.look = null
    this.stick = null
    $('#board').hidden = true
  }
  async lock() {
    if (this.touch || this.locked || this.comm || !this.free) return
    this.fallback = true
    if (!this.canvas.requestPointerLock) return
    try {
      await this.canvas.requestPointerLock({ unadjustedMovement: true })
    } catch (error) {
      if (
        this.free &&
        !this.comm &&
        !this.stop.signal.aborted &&
        (error.name === 'NotSupportedError' || error instanceof TypeError)
      ) {
        try {
          await this.canvas.requestPointerLock()
        } catch {}
      }
      // Retain drag-look when denied, but allow another click to retry.
      this.fallback = false
      this.lockDenied = !this.locked
    }
  }
  resume() {
    this.clear()
    this.lock()
  }
  escape() {
    if (this.typing) {
      this.closeChat()
      return
    }
    if (this.tool) {
      this.tool = null
      return
    }
    if (this.selected.length) {
      this.selected = []
      return
    }
    this.open(pause)
  }
  open(fn) {
    this.clear()
    document.exitPointerLock?.()
    fn()
  }
  chat({ name, text }) {
    const el = document.createElement('div')
    el.innerHTML = '<b>' + esc(name) + '</b> &nbsp;' + esc(text)
    $('#chat').append(el)
    if ($('#chat').children.length > 4) $('#chat').firstChild.remove()
    setTimeout(() => el.remove(), 9700)
  }
  closeChat() {
    const msg = $('#message')
    msg.value = ''
    msg.hidden = true
    msg.blur()
    this.resume()
  }
  switchMode() {
    if (this.comm) this.tool = null
    this.send({ type: 'command' })
  }
  toggleTool(kind) {
    if (kind === 'research') {
      this.tool = null
      this.open(lab)
      return
    }
    const techOnly = tech[kind]?.seconds
    if (techOnly) {
      this.send({ type: 'act', kind, x: 0, z: 0 })
      this.tool = null
    } else this.tool = this.tool === kind ? null : kind
  }
  action(kind) {
    const pt = this.view.ground(this.cursor.x, this.cursor.y)
    this.send({ type: 'act', kind, ...pt, ids: this.selected })
    this.tool = null
  }
  useArmory() {
    if (!this.p.hp || this.p.t || this.comm || this.view.placing || this.placingUntil > clock()) return false
    const { buildings } = this.state
    if (workNear(this.p, buildings, this.map) || !armoryNear(this.p, buildings, this.map)) return false
    this.open(loadout)
    return true
  }
  placeCover() {
    if (this.view.siteProblem || this.p.morph) return
    // A quick E after placement belongs to the new construction even
    // before its first snapshot arrives at a nearby Armory.
    this.placingUntil = clock() + 1
    this.send({ type: 'fortify', yaw: this.p.yaw })
    this.view.placing = false
  }
  toggleLight() {
    this.vision = !this.vision
    if (this.p.t) toast(this.vision ? 'Echolocation on' : 'Echolocation off', 900)
    else sound.lantern(this.vision)
  }
  squad(i, store) {
    const key = 'ZXV'[i]
    if (store) {
      this.squads[i] = [...this.selected]
      toast(this.selected.length ? 'Squad ' + key + ' assigned' : 'Squad ' + key + ' cleared', 1100)
    } else if (this.squads[i].length) {
      this.selected = [...this.squads[i]]
      this.tool = null
    } else toast('Select allies, then press Shift + ' + key, 1600)
  }
  select() {
    const { cursor: b, drag: a } = this,
      click = Math.hypot(a.x - b.x, a.y - b.y) < 6
    const ids = []
    let nearest = 18
    for (const q of this.state.players) {
      if (q.t !== this.p.t || q.hp <= 0) continue
      const pt = this.view.project(q.x, 0, q.z)
      if (click) {
        const d = Math.hypot(pt.x - b.x, pt.y - b.y)
        if (d < nearest) {
          ids[0] = q.id
          nearest = d
        }
      } else if ((pt.x - a.x) * (pt.x - b.x) <= 0 && (pt.y - a.y) * (pt.y - b.y) <= 0) ids.push(q.id)
    }
    this.selected = ids
  }
  bind() {
    const on = (el, event, fn) => el.addEventListener(event, fn, { signal: this.stop.signal })
    const canvas = this.canvas
    on($('#shareRoom'), 'click', copyInvite)
    on($('#lastReport'), 'click', review)
    on($('#result'), 'click', (e) => {
      if (e.target.closest('button')) review()
    })
    on($('#readyUp'), 'click', () => {
      const { lobby, round } = this.state
      if (lobby) this.send({ type: 'ready', round, ready: !lobby.ready.includes(this.p.id) })
    })
    on(window, 'blur', () => this.clear())
    on(document, 'pointerlockchange', () => {
      if (this.locked && (!this.free || this.comm)) document.exitPointerLock?.()
      this.fallback = false
      this.lockDenied = false
      this.mouse.reset()
      this.look = null
      if (!this.locked) this.clear()
    })
    on(window, 'keydown', (e) => {
      if (e.code === 'Escape' || this.paused) return
      if (this.typing) {
        if (e.code === 'Enter') {
          const text = $('#message').value.trim()
          if (text) this.send({ type: 'chat', text })
          this.closeChat()
        }
        return
      }
      if (e.metaKey || e.altKey) return
      if (
        e.ctrlKey &&
        ![
          'ControlLeft',
          'ControlRight',
          'ShiftLeft',
          'ShiftRight',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'Space',
        ].includes(e.code)
      )
        return
      if (e.ctrlKey) e.preventDefault()
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault()
      if (e.repeat || !this.p) return
      if (this.state?.lobby) return
      this.keys.add(e.code)
      if (e.code === 'Tab') $('#board').hidden = false
      if (!this.free) return
      if (e.code === 'Enter') {
        this.clear()
        e.preventDefault()
        $('#message').hidden = false
        $('#message').focus()
      } else if (e.code === 'KeyG') this.switchMode()
      else if (e.code === 'KeyH' && !this.comm) this.send({ type: 'help', round: this.state.round })
      else if (e.code === 'KeyY') {
        const call = this.state.calls
          .filter((q) => q.from !== this.p.id && !q.by)
          .sort((a, b) => b.until - a.until)[0]
        if (call) this.send({ type: 'ack', round: this.state.round, from: call.from, until: call.until })
        else toast('No open requests')
      } else if (e.code === 'KeyF' && !this.comm) this.toggleLight()
      else if (e.code === 'KeyV' && !this.comm && this.p.hp && !this.p.morph) {
        this.view.placing = !this.view.placing
        this.input.fire = this.input.aim = false
      } else if (e.code === 'KeyT') this.open(lab)
      else if (e.code === 'KeyB' || e.code === 'KeyL') {
        if (!this.p.hp || this.p.morph) return
        this.open(e.code === 'KeyB' ? shop : loadout)
      } else if (e.code === 'KeyE') this.useArmory()
      else if (e.code === 'KeyQ' || e.code === 'KeyR') {
        // Match the mouse path. Send a one-shot action during the key
        // event, before the browser can block on another rendered frame.
        this.input[e.code === 'KeyQ' ? 'skill' : 'reload'] = true
        this.transmit()
      } else if (e.code === 'Space') this.input.jump = true
      else if (this.comm && /^Key[ZXV]$/.test(e.code)) this.squad('ZXV'.indexOf(e.code.at(-1)), e.shiftKey)
      else if (this.comm && this.p.t && e.code === 'Digit7') this.toggleTool('runner')
      else if (this.comm && /^Digit[1-6]$/.test(e.code)) this.toggleTool(tools[Number(e.code.at(-1))])
    })
    on(window, 'keyup', (e) => {
      this.keys.delete(e.code)
      if (e.code === 'Tab') $('#board').hidden = true
    })
    on(canvas, 'contextmenu', (e) => e.preventDefault())
    on(canvas, 'wheel', (e) => {
      if (this.comm) this.view.adjustZoom(e.clientX, e.clientY, e.deltaY)
    })
    // Pointer events only signal the first pressed mouse button and the
    // last release. Mouse events preserve the chords used for aiming.
    const down = (e) => {
      if (!this.free) return
      this.cursor = screenPoint(e)
      if (e.pointerType === 'touch') canvas.setPointerCapture(e.pointerId)
      if (this.comm) {
        if (e.button === 2) {
          if (this.tool) this.tool = null
          else this.action('order')
        } else if (this.tool) this.action(this.tool)
        else this.drag = { ...this.cursor, pan: e.button === 1 }
      } else if (this.view.placing) {
        if (e.button === 0) this.placeCover()
        if (e.button === 2) this.view.placing = false
      } else if (e.pointerType === 'touch') {
        if (e.clientX < innerWidth * 0.4) this.stick = { ...this.cursor, id: e.pointerId }
        else this.look = { ...this.cursor, id: e.pointerId }
      } else {
        if (!this.locked) {
          this.look = { ...this.cursor, id: this.mouseId }
          if (!this.fallback) {
            // Consume the click that captures the cursor. If a browser
            // refuses lock, subsequent clicks still fire during drag-look.
            const capture = canvas.requestPointerLock && !this.touch && !this.lockDenied
            this.lock()
            if (capture) return
          }
        }
        if (e.button === 0) this.input.fire = true
        else if (e.button === 2) this.input.aim = true
        else return
        this.transmit()
      }
    }
    on(canvas, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        e.preventDefault()
        down(e)
      } else {
        this.mouseId = e.pointerId
        if (this.comm) canvas.setPointerCapture(e.pointerId)
      }
    })
    on(canvas, 'mousedown', down)
    on(canvas, 'pointermove', (e) => {
      const prev = this.cursor
      this.cursor = screenPoint(e)
      if (!this.free || !this.p) return
      if (this.comm) {
        if (this.drag?.pan) this.view.pan(this.cursor.x - prev.x, this.cursor.y - prev.y)
      } else if (e.pointerId === this.stick?.id) {
        this.input.moveX = clamp((e.clientX - this.stick.x) / 44, -1, 1)
        this.input.moveY = clamp((this.stick.y - e.clientY) / 44, -1, 1)
        this.stick.tip = this.cursor
      } else if (this.locked || this.look?.id === e.pointerId) {
        const k =
          prefs.sensitivity *
          (this.input.aim ? (!this.p.t && this.p.k === 3 ? 0.00082 : 0.00145) : 0.00235) *
          (this.touch ? 1.95 : 1)
        const { dx, dy } = this.locked
          ? this.mouse.move(e)
          : { dx: e.clientX - this.look.x, dy: e.clientY - this.look.y }
        this.p.yaw += dx * k
        this.p.pitch = clamp(this.p.pitch - dy * k, -1.49, 1.49)
        this.look = { ...this.cursor, id: e.pointerId }
      }
    })
    const release = (e) => {
      if (this.drag && !this.drag.pan && this.comm && this.free) this.select()
      this.drag = null
      if (this.stick?.id === e.pointerId) {
        this.stick = null
        this.input.moveX = 0
        this.input.moveY = 0
      }
      if (this.look?.id === e.pointerId || (e.pointerType !== 'touch' && !e.buttons)) this.look = null
      if (e.pointerType !== 'touch') {
        if (e.button === 0 || e.type === 'pointercancel') this.input.fire = false
        if (e.button === 2 || e.type === 'pointercancel') this.input.aim = false
        if (this.free) this.transmit()
      }
    }
    on(window, 'mouseup', release)
    on(window, 'pointerup', (e) => {
      if (e.pointerType === 'touch') release(e)
    })
    on(window, 'pointercancel', release)
    this.hud.controls()
  }
  sample() {
    const key = (k) => +this.keys.has(k)
    const stick = Math.hypot(this.input.moveX || 0, this.input.moveY || 0)
    const sneak = !!(key('ShiftLeft') || key('ShiftRight') || (stick > 0 && stick < 0.71))
    return {
      f: this.input.moveY || key('KeyW') - key('KeyS'),
      r: this.input.moveX || key('KeyD') - key('KeyA'),
      sneak,
      sprint: !sneak,
      ...this.input,
      crouch: !!(key('KeyX') || key('ControlLeft') || key('ControlRight') || this.input.crouch),
      climb: !!key('Space') || !!this.input.climb,
      work: !!key('KeyE') || this.input.work,
      fire: this.input.fire,
      vision: this.vision,
    }
  }
  transmit() {
    if (!this.p || this.comm || this.state.end || this.state.lobby) return
    if (this.input.jump && !this.jumpSeen) this.motion.jump = this.seq + 1
    this.jumpSeen = false
    this.send({
      type: 'input',
      round: this.state.round,
      seen: this.state.time,
      seq: ++this.seq,
      yaw: this.p.yaw,
      pitch: this.p.pitch,
      ...this.sample(),
    })
    this.input.skill = this.input.reload = this.input.jump = false
  }
  update(m) {
    setBases(
      this.map,
      m.buildings.filter((b) => b.kind === 'core'),
    )
    setPassages(this.map, m.phase)
    energize(this.map, m.light, m.faults, m.infestation)
    this.map.sites = siteBoxes(m.buildings)
    this.map.forts = m.buildings.filter((b) => b.kind === 'cover')
    this.hud.chart.update(m.chart)
    m.players = m.players.map(player)
    this.map.contacts = m.players
    const p = m.players.find((q) => q.id === this.info.id),
      old = this.p
    if (m.end || m.lobby) this.reports = m.end?.reports || m.lobby?.reports
    if (old && old.t !== p.t) {
      this.info.team = p.t
      this.vision = false
      this.lastEcho = null
      closeFactionMenu()
      if (this.typing) this.closeChat()
      $('#chat').replaceChildren()
      this.hud.controls()
    }
    p.reloadAt = clock()
    const comm = m.teams[p.t].commander === p.id
    if (comm) {
      const allies = new Set(m.players.filter((q) => q.t === p.t).map((q) => q.id))
      this.selected = this.selected.filter((id) => allies.has(id))
      this.squads = this.squads.map((ids) => ids.filter((id) => allies.has(id)))
    }
    this.acoustics.listen(p, m, comm)
    const fresh = this.resumed || !old || m.round !== this.state.round || !!m.lobby !== !!this.state.lobby
    this.resumed = false
    if (fresh || comm !== this.comm || !p.hp || !old.hp || old.k !== p.k || !!p.morph !== !!old.morph) {
      this.motion = new Prediction()
      this.jumpSeen = false
    }
    if (fresh || comm !== this.comm) {
      this.fallback = false
      this.clear()
      this.selected = []
      this.tool = null
      if (comm || fresh) document.exitPointerLock?.()
      if (fresh) {
        this.squads = [[], [], []]
        this.footsteps.clear()
        this.feed = []
        this.entered = clock()
      }
      this.comm = comm
      this.hud.mode(comm)
      this.hud.hover = null
    } else if (!comm && p.hp && old.hp) {
      this.motion.reconcile(this.map, p, old)
      if (!old.ground && p.ground && old.vy < -2.5 && !p.cling) {
        sound.foot(p, 1, true)
        this.view.stepInWater(p, 1.45)
        this.footsteps.set(p.id, { next: clock() + 0.18 })
      }
      if (p.hp < old.hp) {
        this.view.hurtAt = this.hurt = clock()
        sound.hurt()
      }
      if (p.reload > 0 && !old.reload) p.t ? sound.wet() : sound.reload(p.reload)
    }
    if (m.end && !this.state?.end) {
      document.exitPointerLock?.()
      this.clear()
      sound.deploy()
    }
    if (comm) {
      const contacts = [...m.players, ...m.buildings]
      const observers = contacts.filter((q) => q.t === p.t && q.hp)
      for (const q of contacts)
        if (q.t !== p.t)
          q.unseen =
            !!q.hidden ||
            (!q.marked && !q.carrying && (!spotted(this.map, observers, q) || !this.hud.known(q)))
    }
    if (!fresh && p.t && p.hp && !!p.morph !== !!old.morph) {
      this.clear()
      sound.wet()
    }
    if (m.visor && !comm && p.hp && m.visor[0] !== this.state?.visor?.[0] && m.time - m.visor[0] < 0.18)
      sound.wet()
    this.p = p
    m.received = clock()
    this.state = m
    $('#staging').hidden = !m.lobby
    if (m.lobby) this.lobby(m)
    this.hud.update()
    if (this.paused) {
      updateShop()
      updateLab()
      updateLoadout()
    }
    for (const [event, a, b, c, d, e, f, g, pellet, impact] of m.events) {
      if (event === 'collapse' || event === 'siege') {
        sound.collapse()
        this.notice = event === 'siege' ? 'Both shields have fallen' : 'Passages open  •  Fragment at ' + a
        this.noticeAt = clock()
      } else if (['take', 'bank', 'drop', 'fade'].includes(event)) {
        this.notice =
          event === 'take'
            ? b + ' took the fragment'
            : event === 'bank'
              ? teams[a] + ' banked the fragment • +70 team lumen'
              : event === 'drop'
                ? 'Fragment dropped'
                : 'The fragment faded'
        this.noticeAt = clock()
        if (event === 'bank') sound.deploy()
        else sound.ping()
      } else if (event === 'arc') {
        const units = m.players.concat(m.buildings)
        const from = units.find((q) => q.id === a),
          to = units.find((q) => q.id === b)
        if (from && to && !to.unseen && !from.unseen)
          this.view.shot({ ...from, t: c }, to.x, (to.y || 0) + 1, to.z, false)
      } else if (event === 'spit') {
        const unit = m.players.find((q) => q.id === a) || m.buildings.find((q) => q.id === a)
        if (!unit || unit.unseen) continue
        if (a === p.id && !comm) this.view.hands.organs.attack(unit.swing, unit.k)
        if (!comm && dist(unit, p) < 23) sound.spit(unit, b === 3)
      } else if (event === 'splat') {
        // The wearer sees the fine droplets on the glass. World particles
        // that close to the near plane would fill the view with polygons.
        const face = b === 2 && f === p.id && m.visor
        if (!comm && !face && dist(p, { x: c, z: e }) < 36) this.view.splat(b, c, d, e)
        if (a === p.id && f) g ? sound.hit(true) : sound.wet()
      } else if (event === 'slash') {
        const attacker = m.players.find((q) => q.id === a)
        const victim = m.players.find((q) => q.id === b) || m.buildings.find((q) => q.id === b)
        if (!comm && attacker && !attacker.unseen && victim && !victim.unseen)
          this.view.slash(attacker, victim)
        if (a === p.id && !comm) {
          this.view.hands.organs.attack(attacker?.swing, attacker?.k)
          if (f) {
            this.notice = 'Ambush  •  Double damage'
            this.noticeAt = clock()
          }

          sound.slash(p, f)
          if (b) {
            sound.hit()
          }
        } else if (!comm && attacker && dist(p, attacker) < 19) sound.slash(attacker, f)
      } else if (event === 'shot' || event === 'report') {
        const q = m.players.find((r) => r.id === a) || m.buildings.find((r) => r.id === a)
        if (!q || q.unseen) continue
        const self = a === p.id && !comm
        const distance = dist(q, p)
        const arrival = event === 'shot' && !q.kind
        if (!arrival && !pellet && !comm && distance < 38) sound.shot(q)
        if (event === 'report') {
          this.view.shot(
            q,
            q.x + 22 * Math.sin(q.yaw) * Math.cos(q.pitch),
            q.y + eyeHeight(this.map, q) + 22 * Math.sin(q.pitch),
            q.z - 22 * Math.cos(q.yaw) * Math.cos(q.pitch),
            self,
            'miss',
          )
          continue
        }
        this.view.shot(q, c, d, e, self, impact, !!pellet, arrival)
        if (!pellet && !comm && impact && impact !== 'miss' && dist(p, { x: c, z: e }) < 16)
          sound.impact(impact, { x: c, y: d, z: e })
        if (self && f) sound.hit(g)
      } else if (event === 'burst') {
        this.view.burst(b, c, a, d)
        if (!comm && dist(p, { x: b, z: c }) < 30) sound.burst({ x: b, z: c }, d)
      } else if (event === 'kill') {
        if (e === p.id) this.killer = a
        else if (!comm) this.view.fall(e)
        if (d === p.id) {
          this.frag = b
        }
        this.feed.unshift({ a, b, c, at: clock() })
        this.feed.length = Math.min(this.feed.length, 4)
      } else if (event === 'cap') {
        this.notice = teams[a] + ' linked ' + b
        this.noticeAt = clock()
        sound.ping()
      } else if (event === 'radio' && a === p.t) {
        const reply = d && d !== p.id
        this.chat({ name: b, text: c + (reply ? '   ·   Y to acknowledge' : '') })
        if (reply) sound.ping()
      } else if (event === 'order' && a === p.t) {
        if (comm || p.order) {
          sound.ping()
          toast(comm ? 'Order issued' : 'New order • Move to marker', 1450)
        }
      } else if (event === 'built' && a === p.id) {
        this.placingUntil = 0
        toast('Cover placed   /   Hold E to build')
        sound.reload()
      } else if (event === 'buy' && a === p.id) {
        toast(upgrades[p.t][b].name + ' equipped')
        sound.skill()
      } else if (event === 'research' && a === p.t) {
        this.notice = 'Researching ' + plan(p.t)[b].name
        this.noticeAt = clock()
      } else if (event === 'rig' && a === p.t) {
        this.notice = plan(a).tap.name + ' online  /  ' + b
        this.noticeAt = clock()
      } else if (event === 'alert' && a === p.t) {
        this.notice = b === 'core' ? (p.t ? 'Hive under attack' : 'Core under attack') : 'Defend ' + b
        this.noticeAt = clock()
        sound.ping()
      } else if (event === 'outage' && a === p.t) {
        this.notice =
          plan(p.t)[b].name +
          (p.t ? ' offline  •  Reconnect living tissue' : ' offline  •  Restore nearby extraction')
        this.noticeAt = clock()
      } else if (event === 'lost' && a === p.t) {
        this.notice = plan(a).tap.name + ' lost  /  ' + b
        this.noticeAt = clock()
        sound.ping()
      } else if (event === 'crowded' && a === p.id) toast('Growth blocked · Lumen refunded')
      else if (event === 'tech' && a === p.t) {
        this.notice =
          plan(p.t)[b].name +
          (plan(p.t)[b].hp
            ? ' started'
            : b === 'mantle' || b === 'wings' || (p.t && b === 'armor')
              ? p.t
                ? ' • New form [L]'
                : ' • Armory updated [L]'
              : ' online')
        this.noticeAt = clock()
      } else if (event === 'skill') {
        const actor = this.view.actors.get(a)
        if (actor) actor.userData.skill = 1
        this.view.cast(e, b, c, d)
        if (a === p.id) {
          sound.skill()
          if (p.t) this.view.hands.organs.castAge = 0
        }
      } else if (event === 'command' && a === p.t) toast(c ? 'AI directing team' : b + ' took command', 1450)
    }
  }
  lobby({ lobby, players, teams: status, round }) {
    const roster = teams
      .map((team, t) => {
        const group = players.filter((q) => q.t === t)
        const rows = Array.from({ length: this.info.size }, (_, i) => {
          const q = group[i]
          if (!q) return '<li class="vacant">Open seat</li>'
          const active = lobby.ready.includes(q.id)
          const state = q.bot
            ? 'AI'
            : lobby.reconnecting.includes(q.id)
              ? 'Rejoining'
              : active
                ? 'Ready'
                : 'Waiting'
          const name =
            (q.id === this.p.id ? 'You · ' : '') + esc(q.name) + (status[t].commander === q.id ? ' ◆' : '')
          return (
            '<li><span>' +
            name +
            '</span><small class="' +
            (active ? 'set' : '') +
            '">' +
            state +
            '</small></li>'
          )
        })
        return '<section><h3>' + team + '</h3><ol>' + rows.join('') + '</ol></section>'
      })
      .join('')
    if (this.roster === roster && this.countdown === lobby.countdown && this.lobbyRound === round) return
    this.lobbyRound = round
    const paired = this.info.sideSwap
    $('#stageLabel').textContent = paired
      ? 'Side swap  //  Round ' + (round % 2 ? 1 : 2) + ' of 2'
      : 'Kestrel Station  //  5 vs 5'
    $('#stageTitle').textContent = paired ? 'Deploy as ' + teams[this.p.t] : 'Deployment'
    $('#lastReport').hidden = !this.reports
    $('#lastReport').textContent = this.reports?.length === 2 ? 'View both rounds' : 'View round report'
    this.roster = roster
    this.countdown = lobby.countdown
    $('#manifest').innerHTML = roster
    $('#shareRoom').textContent = this.info.code + '  /  Invite'
    const active = lobby.ready.includes(this.p.id)
    $('#readyUp').textContent = active ? 'Cancel ready' : 'Ready up'
    $('#readyUp').setAttribute('aria-pressed', String(active))
    const count = players.filter((q) => !q.bot).length
    $('#readiness').textContent = lobby.countdown
      ? 'Deployment in ' + lobby.countdown
      : lobby.ready.length + ' / ' + (this.info.bots ? count : 10) + ' ready'
    $('#slots').textContent =
      (this.info.bots ? 'AI fills open seats' : 'All ten seats required') + ' · Esc for menu'
  }
  draw() {
    const now = clock(),
      dt = Math.min(0.09, now - this.last)
    this.last = now
    const p = this.p
    if (!p || this.attempts) {
      this.frame = requestAnimationFrame(() => this.draw())
      return
    }
    if (!this.comm && p.hp && !this.state.end && !this.state.lobby) {
      const input = this.sample()
      if (this.free) {
        p.yaw += (+this.keys.has('ArrowRight') - this.keys.has('ArrowLeft')) * dt * 2.6
        p.pitch = clamp(
          p.pitch + (+this.keys.has('ArrowUp') - this.keys.has('ArrowDown')) * dt * 1.6,
          -1.49,
          1.49,
        )
      }
      if (input.jump && !this.jumpSeen) {
        this.motion.jump = this.seq + 1
        this.jumpSeen = true
      }
      this.motion.advance(this.map, p, input, this.seq + 1, dt)
      p.correction = this.motion.decay(dt)
      const echo = Math.floor(this.state.time / 3.85)
      if (p.t && p.vision && this.lastEcho !== echo) sound.echo()
      this.lastEcho = p.t && p.vision ? echo : -1
      for (const q of this.state.players) {
        const actor = this.view.actors.get(q.id)
        const phase = q === p ? this.view.step : actor?.visible ? actor.userData.phase : null
        let track = this.footsteps.get(q.id)
        if (!track) this.footsteps.set(q.id, (track = { next: 0 }))
        const quiet = footfall(track, q, p, now, phase)
        if (!quiet) continue
        sound.foot(q, quiet, false, track.side)
        this.view.stepInWater(q, quiet, track.side)
      }
    }
    this.view.draw(this.state, p, this.comm, prefs, dt, now, this.input.aim)
    this.hud.draw(now)
    this.frame = requestAnimationFrame(() => this.draw())
  }
}
