import { raster } from './layout.js'

// Two adjacent sets of Z slices hold irradiance and its first directional
// moment. X and Z span the plan and the third texture axis follows height.
// One trilinear sampler fits the animated materials as well as the hull.
export const layers = 12

export function probeVolume(map, lights, cols = 192, rows = 144) {
  const stride = cols * rows,
    samples = stride * layers
  const accum = new Float32Array(samples * 7)
  const bytes = new Uint8Array(samples * 8)
  const dx = (2 * map.w) / cols,
    dz = (2 * map.d) / rows
  // Permanent cover blocks indirect light. Movable seals, active bases and
  // player construction are handled by the live shadow and power passes.
  const w = cols * 3,
    d = rows * 3
  const heights = new Float32Array(w * d)
  for (const wall of map.walls) {
    if (wall.kind === 'seal') continue
    const top = wall.kind === 'wall' ? 13 : wall.h
    raster(map, wall, w, d, (i) => {
      heights[i] = Math.max(heights[i], top)
    })
  }
  for (const { x, y, z, rgb, a, b, gain, nx = 0, nz = 0 } of lights) {
    const vertical = Math.max(4.5, Math.sqrt(a * b) * 0.72)
    const x0 = Math.max(0, Math.floor((x - a + map.w) / dx))
    const x1 = Math.min(cols, Math.ceil((x + a + map.w) / dx))
    const z0 = Math.max(0, Math.floor((z - b + map.d) / dz))
    const z1 = Math.min(rows, Math.ceil((z + b + map.d) / dz))
    for (let j = z0; j < z1; j++)
      for (let i = x0; i < x1; i++) {
        const u = x + map.w - (i + 0.5) * dx,
          v = z + map.d - (j + 0.5) * dz
        const r2 = (u / a) ** 2 + (v / b) ** 2
        if (r2 >= 1) continue
        const range = Math.sqrt(u * u + v * v)
        const normal =
          nx || nz ? Math.min(1, Math.max(0.0, 0.51 - (nx * u + nz * v) / Math.max(range, 0.1))) : 1
        if (normal === 0) continue
        // Each obstruction projects a minimum visible height at the column.
        const n = Math.ceil(range / 0.41)
        let horizon = -Infinity
        for (let s = 1; s < n; s++) {
          const t = s / n
          const ix = Math.floor(((x + map.w - u * t) * 3) / dx)
          const iz = Math.floor(((z + map.d - v * t) * 3) / dz)
          const top = heights[iz * w + ix]
          if (top > 0) horizon = Math.max(horizon, y + (top - y) / t)
        }
        const amplitude = gain * gain * normal * (1 - Math.sqrt(r2)) ** 2
        for (let k = 0; k < layers; k++) {
          const h = (k * 13) / (layers - 1),
            dy = y - h
          const occlusion = Math.min(1, Math.max(0, (h - horizon + 0.5) / 1.2))
          if (occlusion === 0) continue
          const radiance = (amplitude * occlusion) / (1 + (dy / vertical) ** 2)
          const magnitude = radiance * (0.26 * rgb.r + 0.62 * rgb.g + 0.12 * rgb.b)
          const r = magnitude / Math.sqrt(range * range + dy * dy + 0.75)
          const p = 7 * (k * stride + j * cols + i)
          accum[p] += rgb.r * radiance
          accum[p + 1] += rgb.g * radiance
          accum[p + 2] += rgb.b * radiance
          accum[p + 3] += u * r
          accum[p + 4] += dy * r
          accum[p + 5] += v * r
          accum[p + 6] += magnitude
        }
      }
  }
  for (let i = 0; i < samples; i++) {
    const p = i * 7,
      weight = accum[p + 6]
    for (let c = 0; c < 3; c++) {
      const flux = accum[p + c]
      bytes[i * 4 + c] = Math.round(255 * Math.sqrt(flux / (1 + flux)))
      bytes[(i + samples) * 4 + c] = Math.round(127 + (127 * accum[p + 3 + c]) / (weight + 0.002))
    }
    bytes[i * 4 + 3] = bytes[(i + samples) * 4 + 3] = 255
  }
  return { bytes, cols, rows, depth: layers * 2 }
}

export const probeGLSL = `
  uniform highp sampler3D illumination;
  vec3 bounceAt(vec3 point,vec3 N,out vec3 incidentDir){
    vec3 domain=vec3((point.xz+N.xz*.589)/sizeXZ+.5,(clamp((point.y+N.y*.23)/13.,0.,1.)*${layers - 1}.+.5)/${layers * 2}.);
    vec3 flux=texture(illumination,domain).rgb;
    incidentDir=(texture(illumination,domain+vec3(0.,0.,.5)).rgb*255.-127.)/127.;
    return flux*flux;
  }
`
