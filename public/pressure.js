// Relays on the two ends of a duct alternate. The match clock determines
// the valve state, including for spectators and players joining mid-cycle.
// There is deliberately no player proximity, faction or tech input.
const hash = (n) => {
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad)
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296
}
export function outlets(map) {
  const valves = []
  const put = (x, y, z, dx, dz, bank, end, cold = false) => {
    valves.push({ x, y, z, dx, dz, bank, end, cold })
  }
  for (const [i, v] of map.vents.entries()) {
    for (const s of [-1, 1]) {
      const dx = v.axis ? 0 : s,
        dz = v.axis ? s : 0
      put(v.x + dx * (v.w / 2 + 0.11), 2.68, v.z + dz * (v.d / 2 + 0.11), dx, dz, i + 1, s)
    }
  }
  // Drain elbows below the heat recovery cells in Coolant.
  for (const i of [-1, 1])
    for (const s of [-1, 1]) {
      put(-5 + i * (8.61 - 1.87), 5.18, -32 + s * 4.205, -i, 0, 100 + i, s, true)
    }
  return valves
}

export function releaseAge(port, seconds) {
  const span = port.cold ? 13 : 22
  const time = seconds + hash(port.bank) * span
  const cycle = Math.floor(time / span)
  const age = time - cycle * span - 3 - hash(cycle * 2371 + port.bank * 19) * span * 0.51
  return seconds - age >= 2 && (cycle % 2 ? 1 : -1) === port.end ? age : Infinity
}

// Mono source. The steel latch excites three damped modes, followed by a
// much softer band of escaping air. Spatialisation belongs to the listener.
export function valveWaveform(rate) {
  const out = new Float32Array(Math.ceil(rate * 2.74))
  let low = 0,
    high = 0
  const mode = (f, t) => Math.sin(t * f * 2 * Math.PI)
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const noise = hash(i + 53) * 2 - 1
    low += (noise - low) * (1 - Math.exp((-2 * Math.PI * 380) / rate))
    high += (noise - high) * (1 - Math.exp((-2 * Math.PI * 5600) / rate))
    const rattle = (x) =>
      x < 0
        ? 0
        : Math.exp(-x * 23) *
          (0.31 * mode(106, x) + 0.16 * mode(274, x) + 0.11 * mode(705, x) + 0.44 * high * Math.exp(-x * 103))
    const u = Math.max(0, t - 0.167)
    const flow =
      (1 - Math.exp(-u * 67)) * Math.exp(-u * 1.89) * (0.85 + 0.1 * mode(7, u) + 0.05 * mode(15, u))
    out[i] =
      0.78 * rattle(t) +
      0.41 * rattle(t - 0.066) +
      0.19 * rattle(t - 1.39) +
      flow * (0.51 * (high - low) + 0.14 * low + 0.019 * mode(671 - 28 * u, u))
  }
  return out
}
