import { flood } from './power.js'
import { works, progress, stage, workNear } from './fieldworks.js'
import { Chart, cell, charge, darkness, cols, rows } from './scouting.js'
import {
  teams,
  colors,
  role,
  capacity,
  growth,
  armoryNear,
  brood,
  ability,
  seams,
  siegeTime,
  teamIncome,
  personalIncome,
  researchError,
  eyeHeight,
  inDuct,
  plan,
  relayRadius,
  projectCost,
  dist,
  canBuild,
  blocked,
  roundTime,
  clamp,
} from './world.js'
import { icon, $, esc, time } from './icons.js'
import { prefs, pause } from './main.js'

const cream = '#fff9e9',
  gold = '#ebc588',
  black = '#0c0a09be',
  dark = '#100e10ad'
export const tools = ['order', 'tap', 'sentry', 'gate', 'well', 'surge', 'storm', 'research']
const timer = (t) => Math.ceil(Math.max(0, t))
const title = (s) => s.toUpperCase()
export class HUD {
  constructor(game) {
    this.chart = new Chart()
    this.g = game
    this.ctx = game.canvas.getContext('2d')
  }
  known(p) {
    const i = cell(this.g.map, p)
    return i >= 0 && this.chart.pixels.data[i * 4 + 3] < 255
  }
  controls(on) {
    const g = this.g
    $('#comm').innerHTML =
      '<div id="lead"><button id="field">‹ &nbsp; Field &nbsp; [G]</button><div><strong id="energy"></strong><small id="income"></small></div></div><div id="actions">' +
      (g.info.team ? [...tools.slice(0, -1), 'runner', 'research'] : tools)
        .map((name, i) => {
          const data = plan(g.info.team)[name]
          return (
            '<button data-kind="' +
            name +
            '">' +
            icon(data ? name : name === 'research' ? 'book' : 'squad') +
            '<span>' +
            (data ? data.name : name === 'research' ? 'Research' : 'Order') +
            '</span><small></small><b>' +
            (name === 'research' ? 'T' : i || 'RMB') +
            '</b></button>'
          )
        })
        .join('') +
      '</div><div id="hint"></div><div id="squads">' +
      [...'ZXV']
        .map(
          (key) => '<button title="Shift-click to assign selected allies">' + key + ' <span></span></button>',
        )
        .join('') +
      '</div>'
    $('#comm').insertAdjacentHTML(
      'beforeend',
      '<aside id="unitlist"><small>Field team</small>' +
        Array.from({ length: 5 }, () => '<button hidden><b></b><span></span><i></i></button>').join('') +
        '</aside>',
    )
    this.unitButtons = [...document.querySelectorAll('#unitlist button')]
    this.unitButtons.forEach((button) => {
      on(button, 'click', (e) => {
        const id = +button.dataset.id
        g.tool = null
        if (!e.shiftKey) g.selected = [id]
        else if (g.selected.includes(id)) g.selected = g.selected.filter((x) => x !== id)
        else g.selected.push(id)
      })
      on(button, 'dblclick', () => {
        const unit = g.state.players.find((q) => q.id === +button.dataset.id)
        if (!unit?.hp) return
        g.view.zoom = Math.max(g.view.zoom, 2.12)
        g.view.px = unit.x
        g.view.pz = unit.z
      })
    })
    this.groups = [...document.querySelectorAll('#squads button')]
    this.groups.forEach((b, i) =>
      on(b, 'click', (e) => g.squad(i, e.shiftKey || (!g.squads[i].length && g.selected.length > 0))),
    )
    this.buttons = [...document.querySelectorAll('[data-kind]')]
    for (const b of this.buttons) {
      on(b, 'click', () => {
        if (b.getAttribute('aria-disabled') !== 'true') g.toggleTool(b.dataset.kind)
      })
      on(b, 'pointerenter', () => (this.hover = b.dataset.kind))
      on(b, 'pointerleave', () => (this.hover = null))
    }
    on($('#field'), 'click', () => g.switchMode())
    $('#touch').innerHTML =
      '<button id="menuKey">☰</button><button id="commandKey">G</button><button id="visionKey">F</button><button id="buildKey">V</button><button id="reloadKey">R</button><button id="workKey">E</button><button id="skillKey">Q</button><button id="jumpKey">↑</button><button id="lowKey">Duck</button><button id="aimKey">Aim</button><button id="fireKey">Fire</button>'
    on($('#menuKey'), 'click', () => g.open(pause))
    on($('#commandKey'), 'click', () => g.switchMode())
    on($('#visionKey'), 'click', () => g.toggleLight())
    on($('#reloadKey'), 'click', () => (g.input.reload = true))
    on($('#buildKey'), 'click', () => {
      if (!g.p.hp || g.p.morph) return
      g.view.placing = !g.view.placing
      g.input.fire = false
    })
    for (const [key, action] of [
      ['#lowKey', 'crouch'],
      ['#aimKey', 'aim'],
    ]) {
      on($(key), 'pointerdown', (e) => {
        e.target.setPointerCapture(e.pointerId)
        g.input[action] = true
      })
      for (const event of ['pointerup', 'pointercancel']) on($(key), event, () => (g.input[action] = false))
    }
    on($('#skillKey'), 'pointerdown', () => (g.input.skill = true))
    on($('#workKey'), 'pointerdown', (e) => {
      if (g.useArmory()) return
      e.target.setPointerCapture(e.pointerId)
      g.input.work = true
    })
    for (const event of ['pointercancel', 'pointerup']) on($('#workKey'), event, () => (g.input.work = false))
    on($('#jumpKey'), 'pointerdown', (e) => {
      e.target.setPointerCapture(e.pointerId)
      g.input.jump = g.input.climb = true
    })
    for (const event of ['pointerup', 'pointercancel'])
      on($('#jumpKey'), event, () => (g.input.climb = false))
    on($('#fireKey'), 'pointerdown', (e) => {
      e.target.setPointerCapture(e.pointerId)
      if (g.view.placing) {
        g.placeCover()
        return
      }
      g.input.fire = true
      g.transmit()
    })
    for (const e of ['pointerup', 'pointercancel']) on($('#fireKey'), (e) => (g.input.fire = false))
  }
  mode(comm) {
    $('#comm').hidden = !comm
    $('#touch').hidden = !this.g.touch
    $('#touch').classList.toggle('command', comm)
    this.g.canvas.style.cursor = comm ? 'crosshair' : 'default'
  }
  update() {
    const { p, state, comm, info, selected } = this.g
    const team = state.teams[p.t]
    if (comm) {
      const units = state.players.filter((q) => q.t === p.t)
      this.unitButtons.forEach((button, i) => {
        const q = units[i]
        button.hidden = !q
        if (!q) return
        button.dataset.id = q.id
        button.title = 'Select ' + q.name + ' · Shift to add · Double click to focus'
        button.classList.toggle('active', selected.includes(q.id))
        button.classList.toggle('dead', !q.hp)
        button.children[0].textContent = (q.id === p.id ? '◆ ' : '') + q.name
        button.children[1].textContent = q.hp
          ? role(q).name + '   ·   ' + Math.ceil(q.hp)
          : 'Returning in ' + timer(q.dead) + 's'
        button.children[2].style.width = (100 * q.hp) / q.max + '%'
        button.children[2].style.backgroundColor = q.hp < q.max * 0.28 ? '#ff714b' : colors[p.t]
      })
      this.groups.forEach((button, i) => {
        const squad = this.g.squads[i]
        button.querySelector('span').textContent = squad.length || '–'
        button.classList.toggle(
          'active',
          !!squad.length && squad.length === selected.length && squad.every((id) => selected.includes(id)),
        )
      })
      $('#energy').textContent = 'ϟ ' + Math.floor(team.funds)
      $('#income').textContent = '+' + teamIncome(team.rigs).toFixed(2) + '/s · ' + team.rigs + '/5'
      for (const b of this.buttons) {
        const k = b.dataset.kind,
          cost = plan(team.t)[k] ? projectCost(team, k) : 0
        const label =
          k === 'research'
            ? team.project
              ? timer(team.project.left) + 's'
              : 'Tree'
            : k === 'order'
              ? selected.length || 'All'
              : team.project?.kind === k
                ? timer(team.project.left) + 's'
                : team[k] === true
                  ? 'Online'
                  : team[k]
                    ? timer(team[k]) + 's'
                    : 'ϟ ' + cost
        b.querySelector('small').textContent = label
        const unavailable =
          !!team[k] || cost > team.funds || !!(plan(team.t)[k]?.seconds && researchError(team, k))
        b.setAttribute('aria-disabled', unavailable)
        b.classList.toggle('progress', k === 'research' && !!team.project)
      }
    }
    const board = $('#board')
    if (!board.hidden) {
      board.innerHTML =
        '<h3>' +
        this.g.map.name +
        ' &nbsp; // &nbsp; ' +
        info.size +
        'v' +
        info.size +
        ' &nbsp; ' +
        (this.g.ping || '—') +
        ' ms</h3><div class="grid">' +
        teams
          .map((name, t) => {
            const group = state.players
              .filter((q) => q.t === t)
              .sort((a, b) => b.kills + b.caps * 2 - a.kills - a.caps * 2)
            return (
              '<div><h3 style="color:' +
              colors[t] +
              '">' +
              name +
              ' &nbsp; ' +
              group.length +
              '</h3><div class="stat"><span>Callsign</span><b>K</b><b>D</b><b>Caps</b><b title="Fragments delivered">✦</b></div>' +
              group
                .map(
                  (q) =>
                    '<div class="stat ' +
                    (p.id === q.id ? 'me' : '') +
                    '"><span>' +
                    esc(q.name) +
                    (q.bot ? ' <small>AI</small>' : '') +
                    (state.teams[t].commander === q.id ? ' ◆' : '') +
                    '</span><b>' +
                    q.kills +
                    '</b><b>' +
                    q.deaths +
                    '</b><b>' +
                    q.caps +
                    '</b><b>' +
                    q.deliveries +
                    '</b></div>',
                )
                .join('') +
              '</div>'
            )
          })
          .join('') +
        '</div>'
    }
    const result = $('#result'),
      end = state.end
    result.hidden = !end
    if (end)
      result.innerHTML =
        '<div class="eyebrow">' +
        (end.timeout ? 'Time expired' : 'Core destroyed') +
        '</div><h2>' +
        (end.winner < 0 ? 'Draw' : end.winner === p.t ? 'Victory' : 'Defeat') +
        '</h2><p>' +
        p.kills +
        ' eliminations &nbsp; / &nbsp; ' +
        p.deaths +
        ' deaths &nbsp; / &nbsp; ' +
        p.caps +
        ' captures &nbsp; / &nbsp; ' +
        p.deliveries +
        ' fragments</p><small>Next round in ' +
        timer(end.reset - state.time) +
        's</small>'
  }
  text(s, x, y, size, c = cream, align = 'center', mono = false) {
    const a = this.ctx
    a.font = (mono ? '' : '700 ') + size + 'px ' + (mono ? 'Mono' : 'Cond') + ',sans-serif'
    a.textAlign = align
    a.textBaseline = 'middle'
    a.fillStyle = c
    a.shadowColor = '#05090ffc'
    a.shadowBlur = 4
    a.shadowOffsetY = 1
    a.fillText(s, x, y)
    a.shadowBlur = 0
    a.shadowOffsetY = 0
  }
  rect(x, y, w, h, color, stroke = 0) {
    const c = this.ctx
    if (stroke) {
      c.strokeStyle = color
      c.lineWidth = stroke
      c.strokeRect(x, y, w, h)
    } else {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
  }
  line(x, y, X, Y, color, width = 1) {
    const c = this.ctx
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
  }
  dot(x, y, r, col, thick = 0, progress = 1) {
    const a = this.ctx
    a.beginPath()
    a.arc(x, y, r, -Math.PI / 2, Math.PI * (progress * 2 - 0.5))
    if (thick) {
      a.lineWidth = thick
      a.strokeStyle = col
      a.stroke()
    } else {
      a.fillStyle = col
      a.fill()
    }
  }
  plate(x, y, w, h) {
    const c = this.ctx
    const fade = c.createLinearGradient(x, y, x + w, y)
    for (const [u, tint] of [
      [0, '#0a080500'],
      [0.13, '#100d0ac4'],
      [0.46, '#100d0ae3'],
      [0.88, '#0b0908c0'],
      [1, '#0b090800'],
    ])
      fade.addColorStop(u, tint)
    this.rect(x, y, w, h, fade)
    const line = c.createLinearGradient(x, y, x + w, y)
    for (const [u, tint] of [
      [0, '#b9996b00'],
      [0.38, '#b9996bb2'],
      [0.62, '#caaa7aad'],
      [1, '#b9996b00'],
    ])
      line.addColorStop(u, tint)
    this.rect(x, y, w, 1, line)
    this.rect(x, y + h - 1, w, 1, line)
  }
  serif(s, x, y, size, color = cream, align = 'center') {
    const c = this.ctx
    c.font = size + 'px Cond,sans-serif'
    c.fillStyle = color
    c.textAlign = align
    c.textBaseline = 'middle'
    c.shadowBlur = 5
    c.shadowColor = 'black'
    c.fillText(s, x, y)
    c.shadowBlur = 0
  }
  diamond(x, y, r, col, s) {
    const c = this.ctx
    c.save()
    c.translate(x, y)
    c.rotate(Math.PI / 4)
    this.rect(-r, -r, r * 2, r * 2, black)
    this.rect(-r, -r, r * 2, r * 2, col, 1.13)
    c.restore()
    this.serif(s, x, y + 0.5, r * 1.42, col)
  }
  draw(now) {
    const g = this.g,
      { p, state, canvas, view } = g
    const w = innerWidth,
      h = innerHeight,
      c = this.ctx,
      dpr = Math.min(devicePixelRatio, 1.5)
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = w * dpr
      canvas.height = h * dpr
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, w, h)
    const cx = w / 2,
      cy = h / 2
    if (g.comm) this.tactical(w, h, now)
    else this.field(w, h, now)
    const item = state.relic
    const overview = g.comm || g.keys.has('KeyC') || g.keys.has('Tab')
    if (overview) {
      const size = clamp(Math.min(w / 1340, h / 782), 0.75, 1.18)
      c.save()
      c.translate(cx, 0)
      c.scale(Math.min(size, w / 602), Math.min(size, w / 602))
      const bar = 158
      this.plate(-346, -2, 692, 62)

      for (const i of [0, 1]) {
        const b = state.buildings.find((o) => o.kind === 'core' && o.t === i)
        const dir = i ? 1 : -1
        const x = 98 * dir
        this.serif(title(teams[i]) + (p.t === i ? '  ◆' : ''), x, 19, 17, colors[i], i ? 'left' : 'right')
        if (!b) {
          this.text('UNLOCATED', x, 39, 12, cream, i ? 'left' : 'right', true)
          continue
        }
        this.text(
          Math.ceil((b.hp / b.max) * 100) + '%',
          x + bar * dir,
          20,
          13,
          cream,
          i ? 'right' : 'left',
          true,
        )
        this.rect(x, 34, dir * bar, 6, '#bda98688')
        this.rect(x, 35, (dir * bar * b.hp) / b.max, 4, colors[i])
      }
      this.text(time(roundTime - state.time), 0, 14, 16, cream, 'center', true)
      state.points.forEach((n, i) => {
        const x = (i - 2) * 33,
          color = colors[n.owner] || cream
        this.diamond(x, 39, 9, n.unknown ? '#786955' : color, n.unknown ? '?' : n.id)
        if (n.rig) this.rect(x - 7, 54, 14, 3, n.rig === 'online' ? gold : cream)
        if (Math.abs(n.value) < 1 && n.value)
          this.dot(x, 39, 14, colors[+(n.value > 0)], 2, Math.abs(n.value))
      })
      const project = state.teams[p.t].project
      const next = seams[state.phase]
      if (next && !item) {
        this.plate(-115, 59, 230, 20)
        this.text(
          (state.phase ? 'OUTER' : 'INNER') + ' PASSAGES   ' + state.harvest + ' / ' + next,
          0,
          67,
          11,
          gold,
          'center',
          true,
        )
        this.rect(-93, 76, 186 * (state.harvest / next), 1, gold)
      }
      if (item) {
        const goal = p.carrying
          ? 'Return to your ' + (p.t ? 'hive' : 'core')
          : item.carrier
            ? item.team === p.t
              ? 'Escort the carrier'
              : 'Intercept the carrier'
            : 'Claim the sun fragment'
        this.rect(-149, 78, 298, 25, black)
        this.text(title(goal) + '   ' + timer(item.until - state.time) + 's', 0, 90, 15, gold)
      }
      c.translate(0, item ? 47 : 21)
      if (now - g.noticeAt < 2.6) {
        const label = title(g.notice)
        const half = label.length * 4.85 + 16
        this.rect(-half, 57, half * 2, 26, black)
        this.text(label, 0, 70, 16, gold)
      }
      c.restore()
      if (project && w > 860 && g.comm) {
        const txt = title(plan(p.t)[project.kind].name) + '   ' + timer(project.left) + 's'
        this.text(txt, w - 24, 26, 16, gold, 'right')
      }
    } else if (!state.end) {
      // Report only urgent changes in first person. Economic detail lives on C.
      const urgent =
        /^Defend |under attack|offline|open  |shields|Ambush|fragment|New class/i.test(g.notice || '') ||
        g.notice?.includes('• New class')
      if (urgent && now - g.noticeAt < 2.25) this.text(g.notice, cx, 38, 16, gold)
      else if (item && p.carrying)
        this.text('Return home    ' + timer(item.until - state.time) + 's', cx, 38, 15, gold)
    }
    if (item && !g.keys.has('KeyC')) {
      const target = p.carrying ? g.map.bases[p.t] : state.players.find((q) => q.id === item.carrier) || item
      const pt = view.project(target.x, g.comm ? 0 : (target.y || 0) + 2.95, target.z)
      if (pt.visible) {
        this.diamond(pt.x, pt.y, 13, gold, '✦')
        this.text(Math.round(dist(p, target)) + ' M', pt.x, pt.y - 28, 12, cream, 'center', true)
      }
    }
    if (g.keys.has('KeyC') && !g.comm) {
      this.fieldChart(w, h)
      const team = state.teams[p.t]
      const project = team.project
        ? plan(p.t)[team.project.kind].name + '  ' + timer(team.project.left) + 's'
        : team.rigs + ' wells'
      const utility = p.cd ? timer(p.cd) + 's' : 'ready'
      this.text(
        p.lumen +
          ' ϟ    +' +
          personalIncome(team.rigs).toFixed(2) +
          '/s     ·     ' +
          project +
          '     ·     ' +
          ability(p).skill +
          '  ' +
          utility,
        cx,
        h - 44,
        17,
        gold,
      )
      if (w > 670)
        this.text(
          p.t
            ? 'V   REEF      G   COMMAND      L   EVOLVE      B   TRAITS      T   RESEARCH      F   ECHO'
            : 'V   COVER      G   COMMAND      L   ARMORY      B   UPGRADES      T   RESEARCH      F   FLASHLIGHT',
          cx,
          h - 20,
          11,
          cream,
          'center',
          true,
        )
    }
    if (g.typing) this.rect(0, 0, w, h, '#0002')
  }
  drawWall(b, x, y, scale, color) {
    const a = this.ctx
    a.save()
    a.translate(x, y)
    if (b.ux !== undefined) a.rotate(Math.atan2(b.uz, b.ux))
    this.rect((-b.w * scale) / 2, (-b.d * scale) / 2, b.w * scale, b.d * scale, color)
    a.restore()
  }
  fieldChart(w, h) {
    const { map, state, p } = this.g
    const width = Math.min(w * 0.79, h * 1.21),
      scale = width / (2 * map.w),
      depth = scale * map.d * 2
    const x = w / 2,
      y = h / 2,
      left = x - width / 2,
      top = y - depth / 2
    const c = this.ctx
    // Transparent overlay. Keep the player's view, movement and input live.
    c.save()
    c.beginPath()
    const pixels = this.chart.pixels.data
    const square = scale * map.s
    for (let j = 0; j < rows; j++) {
      let start = -1
      for (let i = 0; i <= cols; i++) {
        if (i < cols && pixels[(j * cols + i) * 4 + 3] < 255) {
          if (start === -1) start = i
        } else if (start !== -1) {
          c.rect(left + start * square, top + j * square, (i - start) * square, square + 0.2)
          start = -1
        }
      }
    }
    c.clip()
    this.rect(left, top, width, depth, '#071017ba')
    for (const vent of map.vents)
      this.rect(
        x + (vent.x - vent.w / 2) * scale,
        y + (vent.z - vent.d / 2) * scale,
        vent.w * scale,
        vent.d * scale,
        gold,
      )
    for (const b of map.walls) this.drawWall(b, x + b.x * scale, y + b.z * scale, scale, '#75818b70')
    c.drawImage(this.chart.canvas, left, top, width, depth)
    c.restore()
    for (const n of state.points)
      if (!n.unknown) {
        this.diamond(x + n.x * scale, y + n.z * scale, 11, colors[n.owner] || cream, n.id)
        this.text(title(n.name), x + n.x * scale, y + n.z * scale + 23, 14, cream)
      }
    for (const n of state.buildings)
      if (!n.site && this.known(n))
        this.dot(x + n.x * scale, y + n.z * scale, n.kind === 'core' ? 5 : 3, colors[n.t], 2)
    for (const q of state.players)
      if (q.hp && q.id !== p.id && (q.t === p.t || q.marked || q.carrying || !q.hidden))
        this.dot(x + q.x * scale, y + q.z * scale, 4, colors[q.t])
    if (state.relic) {
      const n = state.players.find((q) => q.id === state.relic.carrier) || state.relic
      this.diamond(x + n.x * scale, y + n.z * scale, 10, gold, '✦')
    }
    if (p.order) this.dot(x + p.order.x * scale, y + p.order.z * scale, 8, gold, 2)
    for (const call of state.calls)
      this.diamond(x + call.x * scale, y + call.z * scale, 10, call.by ? cream : gold, '+')
    c.save()
    c.translate(x + p.x * scale, y + p.z * scale)
    c.rotate(p.yaw)
    c.beginPath()
    c.moveTo(0, -9)
    c.lineTo(6, 6)
    c.lineTo(0, 3)
    c.lineTo(-6, 6)
    c.closePath()
    c.fillStyle = cream
    c.fill()
    c.restore()
  }
  field(w, h, now) {
    const g = this.g,
      { p, state, view, map } = g,
      c = this.ctx,
      x = w / 2,
      y = h / 2,
      kit = role(p)
    const k = clamp(Math.min(w / 1370, h / 799), 0.75, 1.19)
    const hurt = clamp(1 - (now - (g.hurt || 0)) * 2.6, 0, 1)
    const vignette = c.createRadialGradient(x, y, 0.23 * h, x, y, 0.62 * Math.hypot(w, h))
    vignette.addColorStop(0, '#040a1000')
    vignette.addColorStop(1, hurt > 0.1 ? 'rgba(200,15,6,' + (0.24 + hurt * 0.68) + ')' : '#040911b0')

    if (p.morph) {
      const closed = Math.min(1, 3 * p.morph, 3 * (growth[p.form] - p.morph))
      const reach = h * (0.54 - 0.19 * closed + 0.027 * Math.sin(now * 7))
      const membrane = c.createRadialGradient(x, y, reach * 0.32, x, y, reach * 1.55)
      membrane.addColorStop(0, '#21080700')
      membrane.addColorStop(0.56, '#711d1073')
      membrane.addColorStop(1, '#0f0302fc')
      c.save()
      c.globalAlpha = closed
      c.fillStyle = membrane
      c.fillRect(0, 0, w, h)
      c.restore()
    }
    const shade = darkness(map, p)
    if (p.t && p.hp) {
      if (p.ambush || p.stalk >= 1) this.text(p.ambush ? 'Strike' : 'Ambush', x, y + 42, 14, gold)
      else if (p.stalk > 0) this.line(x - 24, h - 38, x - 24 + 48 * p.stalk, h - 38, gold, 1.5)
    } else if (!p.t && p.k === 3 && view.hands.focus > 0.82) {
      const radius = Math.min(w, h) * 0.412
      c.save()
      c.beginPath()
      c.rect(0, 0, w, h)
      c.arc(x, y, radius, 0, 2 * Math.PI, true)
      c.fillStyle = '#030304'
      c.fill('evenodd')
      const edge = c.createRadialGradient(x, y, 0.72 * radius, x, y, radius)
      edge.addColorStop(0, '#08101900')
      edge.addColorStop(0.94, '#15345570')
      edge.addColorStop(1, '#010104')
      this.rect(0, 0, w, h, edge)
      c.restore()
    }
    this.rect(0, 0, w, h, vignette)
    if (state.end || g.keys.has('Tab') || g.keys.has('KeyC')) return
    for (const b of state.buildings) {
      const pt = view.project(b.x, b.h + 0.54, b.z)
      if ((b.kind === 'core' && dist(b, p) > 60) || !pt.visible || (dist(b, p) > 65 && b.kind !== 'core'))
        continue
      if (dist(p, b) > 12 || blocked(map, p, b, 0, 1.5)) continue
      if (Math.abs(pt.x - x) > w * 0.09 || (!b.offline && !b.build && b.hp === b.max)) continue
      if (!b.site || b.build > 0)
        this.text(
          b.offline
            ? 'OFFLINE'
            : b.build > 0
              ? stage(b).toUpperCase() + '  ' + Math.floor(100 * progress(b)) + '%'
              : title(
                  b.kind === 'cover' ? works[b.t].name : plan(b.t)[b.kind]?.name || (b.t ? 'Hive' : 'Core'),
                ),
          pt.x,
          pt.y - 10,
          14,
          colors[b.t],
        )
      this.rect(pt.x - 26, pt.y, 52, 4, black)
      this.rect(pt.x - 26, pt.y, (52 * b.hp) / b.max, 4, colors[b.t])
    }
    for (const q of state.players) {
      if (q.id === p.id || q.hp <= 0) continue
      const friend = q.t === p.t,
        range = dist(p, q)
      if (!friend && !q.marked && !q.carrying) continue
      if (!q.marked && !q.carrying && (range > 48 || blocked(map, p, q, 0, 1.68))) continue
      const pt = view.project(q.x, q.y + eyeHeight(map, q) + 0.52, q.z)
      if (!pt.visible || (friend && (range > 18 || Math.abs(pt.x - x) > 0.105 * w))) continue
      const color = colors[q.t]
      if (q.marked && !friend) this.diamond(pt.x, pt.y, 7, colors[q.t], '!')
      this.dot(pt.x, pt.y, 4, black)
      this.dot(pt.x, pt.y, 3, color)
      if (friend && !q.bot && range < 11 && Math.abs(pt.x - x) < 0.03 * w) {
        this.text(q.name, pt.x, pt.y - 18, 13, color)
        this.rect(pt.x - 17, pt.y - 11, 34, 3, black)
        this.rect(pt.x - 17, pt.y - 11, (34 * q.hp) / q.max, 3, color)
      }
    }
    if (view.placing) {
      this.rect(x - 196, y + 47, 392, 52, black)
      this.text(
        view.siteProblem || title(works[p.t].name) + '   /   4 LUMEN   /   LIMIT 2',
        x,
        y + 64,
        17,
        view.siteProblem ? '#ff957c' : gold,
      )
      this.text('LEFT CLICK   PLACE      /      RIGHT CLICK   CANCEL', x, y + 85, 11, cream, 'center', true)
    } else if (p.flight || p.slow || p.marked) {
      this.text(
        p.slow
          ? 'MAIMED  ' + timer(p.slow)
          : p.flight
            ? 'Flight   ' + timer(p.flight) + 's'
            : 'REVEALED  ' + timer(p.marked) + 's',
        x,
        y + 86,
        16,
        gold,
      )
    }
    if (!p.t && p.reserve === 0)
      this.text(
        p.ammo ? 'NO RESERVE AMMO' : 'EMPTY   /   RESUPPLY AT BASE, GATE OR ARMORY',
        x,
        h * 0.35,
        16,
        gold,
      )
    if (p.order) {
      const pt = view.project(p.order.x, 1.65, p.order.z)
      if (pt.visible) this.diamond(pt.x, pt.y, 13, gold, '!')
    }
    for (const call of state.calls) {
      if (call.from === p.id || (call.by && call.by !== p.id)) continue
      const pt = view.project(call.x, call.y + 2.1, call.z)
      if (pt.visible) this.diamond(pt.x, pt.y, 10, call.by ? cream : gold, '+')
    }
    for (const e of state.effects) {
      const pt = view.project(e.x, 0.5, e.z)
      if (pt.visible) this.text(title(e.kind) + ' ' + timer(e.time), pt.x, pt.y, 20, colors[e.t])
      if (e.kind === 'storm' && dist(p, e) < (e.t ? 10 : 8) && p.t !== e.t)
        this.text('ORBITAL STRIKE   /   EVACUATE', x, y + 110, 24, colors[1])
    }
    c.save()
    c.translate(x, y)
    c.scale(k, k)
    if (!p.hp) {
      this.rect(-170, -52, 340, 150, black)
      this.text(p.t ? 'BROOD FALLEN' : 'VANGUARD FALLEN', 0, -30, 25, colors[1])
      this.text('Slain by ' + (g.killer || 'Orbital strike'), 0, -1, 16)
      this.text(
        (p.lost ? p.lost + ' LOST   /   ' : '') + p.lumen + ' ϟ SAVED',
        0,
        53,
        13,
        p.lost ? colors[1] : cream,
        'center',
        true,
      )
      this.text((p.t ? 'SKITTER' : 'VESPER + JET DASH') + '  /  FREE', 0, 77, 13, cream, 'center', true)
      this.text('RESPAWN IN ' + timer(p.dead), 0, 28, 13, gold, 'center', true)
    }
    c.restore()

    if (shade > 0.72 && !p.vision && !this.darkTip) this.darkTip = now
    if (!p.vision && shade > 0.72 && now - this.darkTip < 3.5)
      this.text(p.t ? 'F    Echolocation' : 'F    Flashlight', x, h - 61, 15, gold)
    const near = state.points.find((n) => dist(n, p) < map.rad)
    if (near && p.hp && !p.morph && (near.contested || near.owner !== p.t)) {
      this.text(
        title(near.name) +
          '   /   ' +
          (near.rig && near.owner !== p.t
            ? 'DESTROY ' + title(plan(near.owner).tap.name)
            : near.contested
              ? 'CONTESTED'
              : near.rig
                ? title(near.rig)
                : near.owner === p.t
                  ? 'LINKED'
                  : 'CAPTURING'),
        x,
        72,
        15,
      )
      this.rect(x - 86, 85, 172 * Math.abs(near.value), 3, colors[+(near.value > 0)])
    }
    const work = workNear(p, state.buildings, map)
    if (p.hp && p.morph) {
      this.text(
        'EVOLVING  /  ' + title(brood[p.form].name) + '    ' + timer(p.morph) + 's',
        x,
        h * 0.71,
        18,
        cream,
      )
      this.rect(x - 110, h * 0.71 + 18, 220, 3, black)
      this.rect(x - 110, h * 0.71 + 18, 220 * (1 - p.morph / growth[p.form]), 3, colors[1])
    } else if (
      p.hp &&
      !p.t &&
      !work &&
      !g.input.aim &&
      !g.input.fire &&
      !p.reload &&
      !view.placing &&
      armoryNear(p, state.buildings, map)
    ) {
      this.text('E    ARMORY     /     ' + p.lumen + ' ϟ', x, h * 0.67, 14, gold, 'center', true)
    } else if (
      p.hp &&
      !p.t &&
      !work &&
      !p.carrying &&
      p.ground &&
      p.y < 0.1 &&
      !g.input.aim &&
      !g.input.fire &&
      !p.reload &&
      !view.placing &&
      charge(map, p) < -0.24
    ) {
      this.text(
        p.purge
          ? 'STERILIZING DECK'
          : g.sample().work
            ? 'HOLD STILL TO PURGE'
            : 'HOLD E    PURGE INFESTATION',
        x,
        h * 0.67,
        14,
        gold,
        'center',
        true,
      )
      if (p.purge) {
        this.rect(x - 78, h * 0.67 + 14, 156, 3, black)
        this.rect(x - 78, h * 0.67 + 14, 156 * p.purge, 3, gold)
      }
    } else if (p.hp && work) {
      const verb = work.build > 0 ? 'BUILD' : 'REPAIR'

      this.text(
        (g.sample().work ? verb + 'ING' : 'HOLD E TO ' + verb) +
          '  •  ' +
          title(work.kind === 'cover' ? works[p.t].name : plan(p.t)[work.kind].name) +
          '  ' +
          Math.floor((work.build ? progress(work) : work.hp / work.max) * 100) +
          '%',
        x,
        98,
        14,
        gold,
      )
    }
    if (!p.hp) return
    // One hairline for vitality. The short arc underneath measures the
    // ability cooldown. Melee forms have no ammo counter.
    const pad = g.touch ? 86 : 32,
      base = h - pad
    const health = p.hp / p.max
    const tint = health < 0.3 ? '#ff7759' : p.t ? '#ec8e69' : '#d9d1bc'
    c.save()
    c.translate(pad, base)
    c.scale(k, k)
    this.text(p.hp, 0, -5, 25, cream, 'left')
    this.line(43, -5, 139, -5, '#090808c9', 5)
    this.line(43, -5, 139, -5, '#d6c29e43', 2)
    this.line(43, -5, 43 + 96 * health, -5, tint, 2)
    if (p.cd) this.dot(153, -5, 6, gold, 1.6, 1 - p.cd / ability(p).cd)
    if (p.shield) this.line(43, -10, 43 + 96 * Math.min(1, p.shield / 3), -10, gold, 1)
    // The reserve is printed on the sleeve. Keep a numeric fallback when
    // the scope replaces the hands, the wrist drops, or the viewport crops it.
    const wristHidden = g.touch || w < 980 || p.reload || !view.hands.cuffVisible
    if (kit.mag > 1 && (p.t || wristHidden)) {
      const edge = (w - 2 * pad) / k
      if (p.reload) {
        const progress = 1 - p.reload / (kit.reload * (p.gear === 'capacitor' ? 0.65 : 1))
        this.line(edge - 76, 12, edge - 76 + 76 * progress, 12, gold, 2)
      }
      const digits = !p.t ? String(p.reserve).length : 0
      this.text(
        p.ammo,
        edge - (digits ? digits * 9 + 14 : 0),
        -5,
        26,
        p.ammo <= capacity(p) * 0.23 ? gold : cream,
        'right',
      )
      if (!p.t) this.text('/ ' + p.reserve, edge, -3, 13, '#d9cab2', 'right', true)
    }
    c.restore()
    if (!g.touch && !g.typing && !g.locked && !g.fallback && now - g.entered < 4)
      this.text('Click to look around', x, h - 30, 14, '#e2d7c8')
    if (g.stick) {
      this.dot(g.stick.x, g.stick.y, 45, '#ffffff88', 2)
      if (g.stick.tip) this.dot(g.stick.tip.x, g.stick.tip.y, 16, '#ffffffbb')
    }
  }
  tactical(w, h, now) {
    const g = this.g,
      { p, state, map, view, tool, selected, drag, cursor } = g
    const { scale } = view,
      team = p.t,
      proj = (q) => view.project(q.x, 0, q.z)
    const pos = proj({ x: -map.w, z: -map.d }),
      width = map.w * scale * 2,
      height = map.d * scale * 2
    const ctx = this.ctx
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.rect(pos.x, pos.y, width, height)
    ctx.fillStyle = '#04101bce'
    ctx.fill('evenodd')
    this.rect(pos.x, pos.y, width, height, '#08112294')
    if (map.voltage) {
      if (this.litMap !== map.signature) {
        this.litMap = map.signature
        const canvas = (this.influence ??= document.createElement('canvas'))
        canvas.width = cols
        canvas.height = rows
        const c = canvas.getContext('2d'),
          img = c.createImageData(cols, rows)
        map.voltage.forEach((e, i) => {
          const alpha = Math.round(94 * Math.abs(e))
          if (alpha)
            img.data.set(
              e > 0
                ? [250, 192, 93, alpha]
                : map.sap && !map.sap[i]
                  ? [121, 98, 119, alpha]
                  : [218, 39, 63, alpha],
              4 * i,
            )
        })
        c.putImageData(img, 0, 0)
      }
      ctx.drawImage(this.influence, pos.x, pos.y, width, height)
    }
    // Overlapping areas of allied awareness keep the bright parts of the map readable.
    ctx.save()
    ctx.beginPath()
    ctx.rect(pos.x, pos.y, width, height)
    ctx.clip()
    for (const q of state.players)
      if (q.t === team && q.hp) {
        const { x, y } = proj(q),
          r = scale * 19
        const grad = ctx.createRadialGradient(x, y, r * 0.2, x, y, r)
        grad.addColorStop(0, colors[team] + '14')
        grad.addColorStop(1, colors[team] + '00')
        this.rect(x - r, y - r, r * 2, r * 2, grad)
      }
    ctx.restore()
    // The grid is paper. Only explored walls indicate the actual perimeter.
    for (const b of map.bridges) {
      const { x, y } = proj(b)
      this.drawWall(b, x, y, scale, '#516e8040')
    }
    for (let i = 1; i < 12; i++)
      this.line(pos.x + (width * i) / 12, pos.y, pos.x + (width * i) / 12, pos.y + height, '#ffffff17')
    for (let i = 1; i < 7; i++)
      this.line(pos.x, pos.y + (height * i) / 7, pos.x + width, pos.y + (height * i) / 7, '#ffffff17')

    for (const b of map.walls) {
      if (b.kind === 'seal') {
        const pt = proj(b)
        this.text(b.label, pt.x, pt.y, 14, gold)
        continue
      }
      if (b.kind !== 'wall') continue
      const { x, y } = proj(b)
      this.drawWall(b, x, y, scale, '#6c869886')
    }
    for (const vent of map.vents) {
      const { x, y } = proj(vent)
      this.rect(
        x - (vent.w * scale) / 2,
        y - (vent.d * scale) / 2,
        vent.w * scale,
        vent.d * scale,
        '#f3b64d8c',
      )
      this.text('V', x, y, 12, cream)
    }
    ctx.drawImage(this.chart.canvas, pos.x, pos.y, width, height)
    // Uncharted regions receive only a paper grid. No unseen terrain
    // or enemy structures are drawn over the knowledge mask.
    for (let i = 1; i < 12; i++)
      this.line(pos.x + (width * i) / 12, pos.y, pos.x + (width * i) / 12, pos.y + height, '#eed29a0e')
    for (let j = 1; j < 7; j++)
      this.line(pos.x, pos.y + (height * j) / 7, pos.x + width, pos.y + (height * j) / 7, '#eed29a0e')
    const middle = proj({ x: 0, z: 0 })
    if (!this.known({ x: 0, z: 0 }) && view.zoom === 1) {
      this.serif('KESTREL STATION', middle.x, middle.y - 8, 17, '#c0945f8c')
      this.text('UNEXPLORED', middle.x, middle.y + 15, 11, '#eed6b370', 'center', true)
    }
    const building = plan(team)[tool]?.hp
    const unit = scale * map.s
    if (team) {
      // Keep the chart's fog intact, including when a relay reaches around
      // an unexplored corner. Show pulses on the actual supply path.
      const projectCell = (i) => ({
        x: pos.x + ((i % cols) + 0.5) * unit,
        y: pos.y + (Math.floor(i / cols) + 0.5) * unit,
      })
      for (const path of state.links || []) {
        const pulse = Math.floor(now * 6) % path.length
        for (let j = 1; j < path.length; j++) {
          if ([path[j], path[j - 1]].some((i) => this.chart.pixels.data[4 * i + 3] === 255)) continue
          const a = projectCell(path[j - 1]),
            b = projectCell(path[j])
          this.line(a.x, a.y, b.x, b.y, '#ff945ac9', 2)
          if (j === pulse) this.dot(b.x, b.y, 2.8, cream)
        }
      }
    }
    for (const n of state.points) {
      if (n.unknown) continue
      const { x, y } = proj(n),
        c = colors[n.owner] || cream
      this.dot(x, y, map.rad * scale, c + '20')
      this.dot(x, y, map.rad * scale, c, 1.6)
      this.diamond(x, y, 12, c, n.id)
      this.text(title(n.name), x, y + Math.max(20, map.rad * scale - 11), 13, cream)
      if (n.owner === team && !n.rig) {
        this.text('+ ' + title(plan(team).tap.name), x, y - 33, 15, gold)
        this.dot(x, y, map.rad * scale + 3, gold, 2)
      }
      if (n.value) this.dot(x, y, 21, colors[+(n.value > 0)], 2.5, Math.abs(n.value))
    }
    if (!team && building && tool !== 'tap')
      for (const n of [
        map.bases[team],
        ...state.points.filter((n) => n.owner === team && n.rig === 'online'),
      ]) {
        const { x, y } = proj(n)
        this.dot(x, y, map.range * scale, colors[team] + '28')
        this.dot(x, y, map.range * scale, colors[team], 1.5)
      }
    for (const q of state.buildings) {
      if (q.unseen || (q.t !== p.t && !this.known(q))) continue
      const { x, y } = proj(q),
        color = colors[q.t]
      if (q.alert > state.time + 8 && q.t === team)
        this.dot(x, y, Math.max(24, q.r * scale) + 8 + Math.sin(now * 7) * 4, gold, 2)
      if (q.kind === 'runner' && view.zoom < 1.85 && Math.hypot(x - cursor.x, y - cursor.y) > 12) {
        this.dot(x, y, 7, black)
        this.dot(x, y, 6, q.offline ? '#9d919b' : color, 2)
        if (q.offline) this.line(x - 4, y + 4, x + 4, y - 4, '#ff6644', 2)
        else this.dot(x, y, 3, q.build ? cream : gold, 1.5, progress(q))
        continue
      }
      if (!q.site) this.dot(x, y, Math.max(11, q.r * scale), color, 2)
      this.text(
        title(q.kind === 'cover' ? works[q.t].name : plan(q.t)[q.kind]?.name || (q.t ? 'Hive' : 'Core')) +
          (q.offline
            ? q.kind === 'runner'
              ? '  /  WITHERS IN ' + timer(60 - state.time + q.lostAt) + 's'
              : '  /  OFFLINE'
            : q.build > 0
              ? '  ·  ' + stage(q).toUpperCase() + ' ' + Math.floor(100 * progress(q)) + '%'
              : ''),
        x,
        y - 22 - q.r * scale,
        14,
        color,
      )
      this.rect(x - 19, y - 14 - q.r * scale, 38, 4, black)
      this.rect(x - 19, y - 14 - q.r * scale, (38 * q.hp) / q.max, 4, color)
    }
    for (const q of state.players) {
      if (!q.hp || q.unseen) continue
      const { x, y } = proj(q),
        color = colors[q.t],
        active = selected.includes(q.id)
      if (q.order && team === q.t) {
        const target = proj(q.order)
        this.line(x, y, target.x, target.y, gold + '88', 1)
        this.dot(target.x, target.y, 10, gold, 1)
      }
      if (active) this.dot(x, y, 12, cream, 1.7)
      this.dot(x, y, 7, black)
      this.dot(x, y, q.bot ? 4.5 : 5.8, color)
      this.line(x, y, x + Math.sin(q.yaw) * 10, y - Math.cos(q.yaw) * 10, color, 2.5)
      if (q.id === p.id) this.dot(x, y, 2.8, black)
      if (Math.hypot(x - cursor.x, y - cursor.y) < 11 || active)
        this.text((q.t ? role(q).name : 'Vanguard') + '  ·  ' + q.name + ' ' + q.hp, x, y - 19, 14, cream)
    }
    for (const call of state.calls) {
      const { x, y } = proj(call)
      const color = call.by ? cream : gold
      this.diamond(x, y - 19, 10, color, '+')
      this.text(call.text, x, y - 39, 14, color)
    }
    for (const e of state.effects) {
      const { x, y } = proj(e)
      this.dot(
        x,
        y,
        (e.kind === 'ward' ? 6 : e.kind === 'storm' ? (e.t ? 10 : 8) : 12) * scale,
        colors[e.t] + '66',
      )
      this.text(timer(e.time), x, y, 25)
    }
    if (drag && !drag.pan) {
      this.rect(drag.x, drag.y, cursor.x - drag.x, cursor.y - drag.y, '#aceaff30')
      this.rect(drag.x, drag.y, cursor.x - drag.x, cursor.y - drag.y, '#aceaff', 1)
    }
    if (tool) {
      const pt = view.ground(cursor.x, cursor.y)
      const error =
        !this.known(pt) && tool !== 'order'
          ? 'Scout this ground first'
          : building && canBuild(map, state.points, state.buildings, team, tool, pt)
      const r = tool === 'surge' ? 12 : tool === 'storm' ? (team ? 10 : 8) : plan(team)[tool]?.r || 1
      const color = error ? '#ff473c' : gold
      this.dot(cursor.x, cursor.y, r * scale, color + '45')
      this.dot(cursor.x, cursor.y, r * scale, color, 2)
      if (team && relayRadius[tool] && !error) {
        const key = [map.phase, cell(map, pt), tool].join('/')
        if (this.previewKey !== key) {
          this.previewKey = key
          this.extension = flood(map, pt, relayRadius[tool])
        }
        for (const [i, d] of this.extension) {
          if (this.chart.pixels.data[i * 4 + 3] === 255) continue
          this.rect(
            pos.x + (i % cols) * unit,
            pos.y + Math.floor(i / cols) * unit,
            unit,
            unit,
            map.sap[i] > 0.24 ? '#ffd89811' : d > relayRadius[tool] - 2 ? '#ff8d413d' : '#ffb05f78',
          )
        }
      }
      this.text(error || title(plan(team)[tool]?.name || tool), cursor.x, cursor.y - 22, 17)
    }
    const hint = this.hover || tool
    const label =
      (hint === 'research' ? 'Choose a research branch or unlock new classes  [T]' : '') ||
      (plan(team)[hint]
        ? (plan(team)[hint].seconds
            ? (researchError(state.teams[team], hint) || plan(team)[hint].seconds + 's') + '   /   '
            : '') + plan(team)[hint].desc
        : '') ||
      (!selected.length && state.points.some((n) => n.owner === team && !n.rig)
        ? 'Well linked   •   Choose ' +
          plan(team).tap.name +
          ' [1] and click the gold ring to start production'
        : '') ||
      (selected.length ? selected.length + ' selected   •   Shift + Z / X / V to save   •   ' : '') +
        'Drag to select   •   Right-click to order   •   Scroll to zoom'
    if ($('#hint').textContent !== label) $('#hint').textContent = label
    for (const b of this.buttons) b.classList.toggle('chosen', tool === b.dataset.kind)
  }
}
