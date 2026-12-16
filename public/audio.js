import { outlets, releaseAge, valveWaveform } from './pressure.js'
import { cues } from './sound/cues.js'
import { travel, mixAt, stepMix, defaultSteps } from './acoustics.js'
import { clamp } from './world.js'

let audio,
  master,
  score,
  space,
  valve,
  bank,
  scoreGain = 0.75,
  ownSteps = defaultSteps,
  level = 0
let scene,
  generation = 0,
  alarm = 0
const beds = new Map(),
  playing = new Set()
const stems = ['voices', 'stone', 'cistern', 'hive', 'siege']
const dry = { pan: 0, gain: 1, delay: 0, cutoff: 19800 }
const pitch = () => 0.94 + Math.random() * 0.12
function target(node, value, rate = 0.23) {
  if (node) node.gain.setTargetAtTime(value, audio.currentTime, rate)
}
function gain(parent, level) {
  const node = audio.createGain()
  node.gain.value = level
  node.connect(parent)
  return node
}
async function load(name) {
  const response = await fetch('/sound/' + name)
  if (!response.ok) throw Error('Unavailable sound ' + name)
  return audio.decodeAudioData(await response.arrayBuffer())
}
function reverb() {
  // Uncorrelated early returns and a darker, diffuse vault tail. Music bypasses it.
  const response = audio.createBuffer(2, Math.floor(audio.sampleRate * 2.94), audio.sampleRate)
  for (let side = 0; side < 2; side++) {
    const data = response.getChannelData(side)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / audio.sampleRate
      last = 0.72 * last + 0.28 * (Math.random() * 2 - 1)
      if (t > 0.046) data[i] = last * Math.exp(-2.54 * t) * 0.017
    }
    for (const [t, amp] of [
      [0.019, 0.184],
      [0.047, -0.158],
      [0.072, 0.17],
      [0.107, -0.12],
      [0.142, 0.092],
      [0.224, 0.072],
    ])
      data[Math.round((t + 0.008 * side) * audio.sampleRate)] = amp
  }
  const hall = audio.createConvolver()
  hall.normalize = false
  hall.buffer = response
  hall.connect(master)
  return gain(hall, 0.3)
}
async function stem(name) {
  const buffer = await load(name + '.mp3')
  const src = audio.createBufferSource()
  src.buffer = buffer
  src.loop = true
  const bus = gain(name === 'voices' || name === 'siege' ? score : master, 0)
  src.connect(bus)
  src.start(0, audio.currentTime % buffer.duration)
  beds.set(name, bus)
  target(bus, scene ? scene.mix?.[name] || 0 : name === 'voices' ? 0.19 : 0, 1)
}
function init() {
  audio = new AudioContext()
  const limiter = audio.createDynamicsCompressor()
  limiter.threshold.value = -14
  limiter.ratio.value = 5
  limiter.attack.value = 0.002
  limiter.release.value = 0.19
  limiter.connect(audio.destination)
  master = gain(limiter, 0)
  score = gain(master, scoreGain)
  space = reverb()
  const wave = valveWaveform(audio.sampleRate)
  valve = audio.createBuffer(1, wave.length, audio.sampleRate)
  valve.copyToChannel(wave, 0)
  bank = load('field.wav')
    .then((b) => {
      bank = b
      return b
    })
    .catch((error) => {
      bank = null
      console.warn(error)
    })
  for (const name of stems) stem(name).catch((error) => console.warn(error))
}
export function volume(v, music = 0.75, steps = defaultSteps) {
  level = v
  ownSteps = steps
  scoreGain = music
  if (!audio && !v) return
  if (!audio) init()
  if (audio.state === 'suspended') audio.resume()
  target(master, v * 0.86, 0.012)
  target(score, music, 0.08)
}
function cue(name, strength, at = dry, rate = 1, delay = 0, room = true) {
  if (!level || !bank || !at || !cues[name] || strength * at.gain < 0.003) return
  if (bank instanceof Promise) {
    // Don't replay a backlog of combat sounds if a slow connection finishes mid-match.
    const id = generation
    if (name === 'oath')
      bank.then(() => {
        if (id === generation) cue(name, strength, at, rate, delay, room)
      })
    return
  }
  play(bank, ...cues[name], strength, at, rate, delay, room)
}
function play(buffer, start, seconds, strength, at, rate, delay, room) {
  if (playing.size >= 56 && at !== dry) return
  const src = audio.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  let tail = src
  if (at.cutoff < 17000) {
    const air = audio.createBiquadFilter()
    air.frequency.value = at.cutoff
    air.Q.value = -3
    tail = src.connect(air)
  }
  const panner = audio.createStereoPanner()
  panner.pan.value = at.pan
  const amp = gain(master, strength * at.gain)
  tail.connect(panner).connect(amp)
  if (room) amp.connect(space)
  playing.add(src)
  src.onended = () => {
    playing.delete(src)
    amp.disconnect()
  }
  const when = audio.currentTime + delay + at.delay
  src.start(when, start)
  src.stop(when + seconds / rate)
}
function source(q) {
  if (!q || !scene || q.id === scene.p?.id) return dry
  if (!scene.p || q.unseen || scene.comm) return null
  return travel(scene.map, scene.p, q)
}
function tension(gain) {
  if (audio) alarm = Math.max(alarm, audio.currentTime + gain)
}
function layers() {
  if (!scene?.p || !audio) return
  const { p, map, state, comm } = scene
  const stress = clamp((alarm - audio.currentTime) / 3, 0, 1)
  const mix = (scene.mix = mixAt(map, p, state, comm, stress))
  for (const name of beds.keys()) target(beds.get(name), mix[name], name === 'siege' ? 0.59 : 1.21)
  target(space, mix.space)
}
export function atmosphere(map) {
  const session = (scene = { map, steps: new Map() })
  const ports = outlets(map)
  let heardAt = -Infinity
  let lastBeat = 0,
    nextBreath = 0
  return {
    listen(p, state, comm) {
      session.p = p
      session.state = state
      session.comm = comm
      layers()
      // Only play the onset when we actually cross it. Rejoining in the
      // middle of a release or pausing cannot queue a burst of old knocks.
      const elapsed = state.time - heardAt
      heardAt = state.time
      if (!audio || !p.hp || comm || state.end) return
      if (level && elapsed > 0 && elapsed < 0.32) {
        for (const port of ports) {
          const age = releaseAge(port, state.time)
          if (age < 0 || age >= elapsed || Math.hypot(port.x - p.x, port.z - p.z) > 15) continue
          const at = travel(map, p, { x: port.x, y: port.y - 0.78, z: port.z })
          const strength = (alarm > audio.currentTime ? 0.066 : 0.164) * at.gain
          if (strength > 0.006)
            play(valve, 0, valve.duration, strength, { ...at, gain: 1 }, port.cold ? 0.82 : 1, 0, true)
        }
      }
      for (const [side, band] of state.steps || []) {
        const at = { pan: side * 0.48, gain: 1, delay: 0.02, cutoff: band === 2 ? 1080 : 760 }
        const sample = (p.t ? 'boot' : 'claw') + Math.floor(Math.random() * 4)
        cue(sample, [0.005, 0.014, 0.028][band], at, pitch() * 0.93)
      }
      const now = audio.currentTime
      const wounded = Math.max(0, 1 - (2 * p.hp) / p.max)
      const center = Math.max(0, 1 - Math.hypot(p.x, p.z) / 15)
      if (now > lastBeat && (wounded || center)) {
        cue('heart', 0.11 * center + 0.18 * wounded, dry, 1 + wounded * 0.4)
        lastBeat = now + (1.48 - 0.52 * wounded - 0.146 * (state.phase || 0))
      }
      if (wounded && now > nextBreath) {
        cue('breath', 0.2 * wounded, dry, p.t ? 0.72 : 1)
        nextBreath = now + 1.51
      }
    },
    stop() {
      if (scene !== session) return
      generation++
      scene = null
      alarm = 0
      if (!audio) return
      for (const src of playing) src.stop()
      for (const [name, node] of beds) target(node, name === 'voices' ? 0.19 : 0, 0.37)
      target(space, 0.31)
    },
  }
}
export const sound = {
  collapse() {
    cue('rupture', 0.88)
    tension(4)
  },
  wet() {
    cue('tear', 0.24, dry, pitch())
  },
  spit(q, moth) {
    const at = source(q)
    cue(moth ? 'wings' : 'tear', 0.49, at, pitch())
    // Thorn pods expel spores, but only a living attacker has a voice.
    if (q.k != null) cue('cry' + q.k, 0.22, at, pitch())
  },
  slash(q, ambush) {
    const at = source(q)
    cue('swipe', 0.49, at, q.k === 4 ? 0.68 : pitch())
    cue('cry' + q.k, ambush ? 0.71 : 0.46, at, pitch())
    if (at?.gain > 0.23) tension(3)
  },
  hover() {
    cue('gust', 0.047, dry, 1.6, 0, false)
  },
  click() {
    cue('lock', 0.107, dry, pitch(), 0, false)
  },
  deploy() {
    cue('oath', 0.49)
  },
  shot(q) {
    const at = source(q)
    cue('report' + (q.k ?? 0), 0.93, at, 0.975 + 0.05 * Math.random())
    if (at?.gain > 0.25) tension(3.1)
  },
  impact(type, pos) {
    cue(type === 'sap' ? 'tear' : type === 'metal' ? 'lock' : 'stone', 0.54, source(pos), pitch())
  },
  echo() {
    cue('breath', 0.17, dry, 0.62)
    cue('gust', 0.16, dry, 1.41, 0.37)
  },
  foot(q, quiet, land = false, side = 0) {
    if (!scene || !level) return
    const mix = stepMix(q, scene.p, quiet, land, ownSteps)
    if (!mix.dry && !mix.wet) return
    const at = mix.self ? { ...dry, pan: side * 0.09, cutoff: 4700 } : source(q)
    if (!at) return
    const previous = scene.steps.get(q.id)
    const k =
      previous == null ? Math.floor(Math.random() * 4) : (previous + 1 + Math.floor(Math.random() * 3)) % 4
    scene.steps.set(q.id, k)
    const speed = pitch() * (q.t && q.k === 1 ? 0.79 : 1) * (land ? 0.86 : 1)
    const sample = q.t ? (q.k === 4 ? 'tread' : 'claw' + k) : 'boot' + k
    cue(sample, mix.dry, at, speed, 0, !mix.self)
    if (mix.wet) cue('water' + k, mix.wet, at, pitch(), 0.007, !mix.self)
  },
  hit(critical = false) {
    cue('tear', 0.236, dry, 1.42)
    if (critical) cue('lock', 0.19, dry, 1.76, 0.031)
  },
  hurt() {
    cue('tread', 0.41)
    cue('breath', 0.2, dry, pitch())
    tension(5)
  },
  burst(pos, kind) {
    if (kind === 'purge') {
      const at = source(pos)
      cue('gust', 0.22, at, 1.27)
      cue('tear', 0.127, at, 0.69, 0.13)
      cue('gust', 0.113, at, 0.68, 0.22)
      return
    }
    cue('rupture', 0.53, source(pos), 1.25)
  },
  ping() {
    cue('order', 0.21, dry, 1.34, 0, false)
  },
  skill() {
    cue('gust', 0.34)
    cue('draw', 0.23, dry, 0.82)
  },
  reload(duration = 1) {
    cue('draw', 0.34)
    cue('lock', 0.18, dry, 0.7, 0.22 * duration)
    cue('lock', 0.42, dry, pitch(), 0.627 * duration)
    cue('draw', 0.26, dry, 1.36, 0.79 * duration)
  },
  lantern(on) {
    cue('lock', 0.19, dry, on ? 1.13 : 0.82)
    if (on) cue('gust', 0.17)
  },
}
