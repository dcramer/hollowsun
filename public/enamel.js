import * as T from '/three/build/three.module.min.js'

// Packed, periodic surface scan for the equipment and hull. The channels
// describe chipped coating, milled grain and accumulated dirt respectively.
// Generate once, independent of view and texture resolution.
function wearMask() {
  const size = 512
  let seed = 2317
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const data = new Uint8Array(size * size * 4)
  const hash = Float32Array.from({ length: 65536 }, () => rand() - 0.5)
  function layer(n, x, y) {
    const u = (x * n) / size,
      v = (y * n) / size,
      i = u | 0,
      j = v | 0
    const a = u - i,
      b = v - j
    const l = (i + 1) % n,
      k = (j + 1) % n
    return (
      ((1 - a) * hash[j * n + i] + a * hash[j * n + l]) * (1 - b) +
      ((1 - a) * hash[k * n + i] + a * hash[k * n + l]) * b
    )
  }
  for (let y = 0; y < size; y++) {
    const streak = rand() * 42
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const patina =
        layer(8, x, y) * 0.36 +
        layer(16, x, y) * 0.31 +
        layer(32, x, y) * 0.29 +
        layer(64, x, y) * 0.24 +
        layer(128, x, y) * 0.17
      data[i] = Math.max(0, Math.min(255, 127 + patina * 175 + (rand() - 0.5) * 88))
      data[i + 1] = 60 + rand() * 91 + streak
      data[i + 2] = Math.max(0, Math.min(255, 128 + patina * 257))
      data[i + 3] = 255
    }
  }
  // Scratches cut through the finish in groups. Wrap each stroke at tile seams.
  for (let i = 0; i < 840; i++) {
    const x = rand() * size,
      y = rand() * size,
      a = rand() * Math.PI
    const span = 4 + rand() ** 6 * 104,
      n = 1 + Math.floor(rand() ** 3 * 5)
    for (let j = 0; j < n; j++) {
      const offset = j * rand() * 7,
        length = span * (0.44 + rand() * 0.56)
      const angle = a + rand() * 0.056
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      for (let t = 0; t < length; t += 0.64) {
        const u = (x + dx * t + offset * dy + size) & 511,
          v = (y + dy * t - offset * dx + size) & 511
        const ix = (v * size + u) * 4
        const cut = (0.2 + 0.8 * rand()) * Math.sin((t * Math.PI) / length)
        data[ix] = Math.max(data[ix], 137 + cut * 118)
        data[ix + 1] *= 1 - 0.98 * cut
      }
    }
  }
  const tex = new T.DataTexture(data, size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
export const enamel = wearMask()
