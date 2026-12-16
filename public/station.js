import { fit } from './interiors.js'
import { exchanger, canopy, conduit } from './process.js'
import { bulkhead, serviceBay, marking } from './fabrication.js'
import * as T from '/three/build/three.module.min.js'
import { Parts, halo } from './models.js'

export const frame = 0x344357,
  rail = 0x18232f,
  rim = 0x97afba,
  panel = 0xbfc7c7,
  orange = 0xf76123
const tau = Math.PI * 2
const decks = [
  ['A', 'COOLANT', 0x3bbbe6],
  ['B', 'FUSION', 0xe66c30],
  ['C', 'BIOSPHERE', 0x9cbe4b],
  ['D', 'FREIGHT', 0xf2a932],
  ['E', 'LAUNCH', 0xef5436],
  ['06', 'DOCK A', 0xd3924b],
  ['07', 'UPLINK', 0x4193d6],
  ['08', 'DOCK B', 0x935ed7],
  ['09', 'MED LAB', 0x24cfa7],
  ['10', 'TRANSIT', 0x5187ac],
]
export function district(x, z) {
  if (Math.abs(x) > 54 && Math.abs(z) > 16) return x < 0 ? (z > 0 ? 5 : 6) : z < 0 ? 7 : 8
  if (Math.abs(z) < 16 && Math.abs(x) > 47) return x < 0 ? 3 : 4
  if (Math.abs(x) > 25) return 9
  return z < -16 ? 0 : z > 16 ? 2 : 1
}
const plates = new Map()
export function placard(n, label, ad = false) {
  const [id, deck, tint] = decks[n]
  const code = id + label + ad
  if (!plates.has(code)) {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = ad ? 656 : 168
    const c = canvas.getContext('2d')
    const paint = '#' + tint.toString(16).padStart(6, '0')
    const text = (label, font, color, x, y, width) => {
      c.fillStyle = color
      c.font = font
      c.fillText(label, x, y, width)
    }
    c.fillStyle = '#101a24'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.fillStyle = paint
    c.fillRect(0, 0, 185, 168)
    text(id, '900 123px Cond, sans-serif', '#101820', id.length === 1 ? 58 : 32, 126, 128)
    text(label || deck, 'bold 99px Cond, sans-serif', '#d3e0e5', 218, 128, 684)
    text(
      'K E S T R E L   /   0 9      •      O R B I T A L    S E R V I C E S',
      '22px monospace',
      paint,
      223,
      39,
      650,
    )
    for (let j = 0; j < 3; j++) {
      c.beginPath()
      c.moveTo(908 + j * 27, 132)
      c.lineTo(939 + j * 27, 37)
      c.lineTo(956 + j * 27, 37)
      c.lineTo(925 + j * 27, 132)
      c.fill()
    }
    if (ad) {
      c.fillStyle = paint
      c.fillRect(0, 168, 1024, 495)
      const copy = [
        ['EXPOSURE IS', 'EXPERIENCE.', 'VOLUNTEER FOR SURFACE DUTY'],
        ['ALL LIMBS', 'ACCOUNTED FOR?', 'CHECK BEFORE CLOCKING OUT'],
        ['NO CASUALTIES', 'THIS SHIFT.*', '* EXCLUDES CONTRACTORS'],
        ['THE SUIT IS', 'COMPANY PROPERTY.', 'RETURN BEFORE EVACUATION'],
      ][n % 4]
      for (let j = 0; j < 2; j++)
        text(copy[j], '900 164px Cond,sans-serif', '#0e1924', 36, 362 + j * 148, 940)
      text(copy[2], 'bold 39px monospace', '#0e1924', 42, 614, 930)
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    plates.set(code, new T.MeshBasicMaterial({ map, color: ad ? 0x8b9397 : 0xbac7cc }))
  }
  return new T.Mesh(new T.PlaneGeometry(1, 1), plates.get(code))
}
export function port(tex, light, high = false) {
  const group = new T.Group(),
    b = new Parts(),
    w = 6.75,
    h = high ? 4.36 : 7.4,
    y = high ? 10.42 : 5.25
  // The glass is flush with the hull. The eye moves relative to the
  // foreground ribs, but the distant planet only shifts with viewing angle.
  const sky = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.ShaderMaterial({
      uniforms: { space: { value: tex.tracery } },
      vertexShader: `
 varying vec3 world; varying vec2 local;varying vec3 right;
 void main(){
 local=uv;world=(modelMatrix*vec4(position,1.)).xyz;right=normalize(modelMatrix[0].xyz);
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
      fragmentShader: `
 uniform sampler2D space;varying vec3 world; varying vec2 local;varying vec3 right;
 void main(){
 vec3 dir=normalize(world-cameraPosition);
 vec2 p=vec2(.5+.492*dot(dir.xz,vec2(.7071,-.7071)),.512+dir.y*.48);
 vec3 color=texture2D(space,p).rgb;
 float angle=dot(dir,right);
 float uvFade=length(local-vec2(.5));
 color=color*(.837-.067*uvFade)+vec3(.011,.032,.049)*(.56+angle*angle);
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 }`,
    }),
  )
  sky.position.set(0, y, 0.035)
  group.add(sky)
  for (const s of [-1, 1]) {
    for (const [r, d, c] of [
      [0.19, 0.26, rail],
      [0.131, 0.36, rim],
      [0.088, 0.43, frame],
    ]) {
      b.box(c, 0, y + s * h * 0.5, 0.11, w + 0.4, r * 2, d)
      b.box(c, s * w * 0.5, y, 0.11, r * 2, h, d)
    }
    for (const v of [-1, 1])
      b.box(
        frame,
        s * (w * 0.5 - 0.21),
        y + v * (h * 0.5 - 0.22),
        0.182,
        0.83,
        0.36,
        0.35,
        0,
        0,
        -v * s * 0.77,
      )
    b.box(frame, s * 1.078, y, 0.197, 0.136, h, 0.273)
    b.box(rim, s * 1.078, y, 0.332, 0.042, h, 0.016)
    b.box(0x93c9ee, 0, y + s * (h * 0.5 - 0.17), 0.152, 4.52, 0.031, 0.062, 0, 0, 0, true)
    for (let j = 0; j < 10; j++) b.box(rail, (j - 4.5) * 0.647, y + s * (h * 0.5), 0.327, 0.079, 0.084, 0.038)
  }
  group.add(light.dress(b.group()))
  return group
}
export function wallBay(light, n, ad = false, variant = 0) {
  const g = new T.Group(),
    b = new Parts(),
    line = decks[n][2]
  for (const s of [-1, 1]) {
    const x = 3.22 * s
    b.box(rail, x, 6.42, 0.08, 0.53, 12.9, 0.235)
    b.box(frame, x, 6.41, 0.16, 0.394, 12.8, 0.427)
    for (const y of [1.63, 5.5, 9.46]) {
      b.box(rim, x, y, 0.382, 0.198, 3.26, 0.144)
      b.box(line, x, y - 0.923, 0.466, 0.207, 0.551, 0.053)
      b.box(rail, x, y + 0.87, 0.466, 0.107, 1.12, 0.031)
    }
    b.box(frame, x - s * 0.53, 6.395, 0.339, 0.393, 1.771, 0.35, 0, 0, s * 0.74)
    if (s === 1) fit(g, light, 'bracket', x - 0.104, 6.244, 0.319, 1.081, 1.173, 0, 1.029)
  }
  b.box(rail, 0, 0.28, 0.098, 6.65, 0.52, 0.23)
  b.box(line, 0, 0.531, 0.137, 6.42, 0.067, 0.19)
  b.box(line, 0, 3.39, 0.014, 6.42, 0.194, 0.047)
  b.box(rail, 0, 3.61, 0.017, 6.42, 0.029, 0.074)
  for (let j = 0; j < 3; j++) {
    b.tube(
      [frame, rim, line][j],
      0,
      6.83 + j * 0.338,
      0.304,
      0.157,
      0.157,
      6.87,
      10,
      0,
      false,
      0,
      Math.PI / 2,
    )
  }
  for (const s of [-1, 1]) b.box(rail, s * 2.12, 7.14, 0.34, 0.125, 1.057, 0.427)
  b.box(frame, 0, 7.756, 0.106, 6.64, 0.31, 0.82)
  b.box(rim, 0, 7.87, 0.523, 6.64, 0.061, 0.02)
  serviceBay(g, b, light, n, line, ad, variant)
  if (ad) {
    b.box(rail, 0, 1.965, 0.153, 3.96, 2.544, 0.242)
    const plac = placard(n, 'SAFETY FIRST', true)
    plac.position.set(0, 1.965, 0.288)
    plac.scale.set(3.83, 2.423, 1)
    g.add(plac)
  }
  g.add(light.dress(b.group()))
  return g
}
export function connect(geo, c, p, q, r, lit = false) {
  const a = new T.Vector3(...p),
    b = new T.Vector3(...q),
    d = b.clone().sub(a)
  const m = a.lerp(b, 0.5),
    len = d.length()
  const rot = new T.Euler().setFromQuaternion(
    new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()),
  )
  geo.box(c, m.x, m.y, m.z, r, len, r, rot.x, rot.y, rot.z, lit)
}
// The two faces of a pressure door point to different destinations.
// Give the wells the same call signs here, on the chart and in orders.
function destination({ x, z, axis, label }, dir) {
  if (label === 'INNER' || label === 'OUTER') return placard(9, label + ' LOCK')
  if (axis) {
    if (Math.abs(z) > 40 && z * dir < 0) return placard(9, z < 0 ? 'SKYWAY' : 'CARGO BRIDGE')
    if (Math.abs(z) === 15 && Math.abs(x) > 50 && z * dir > 0) return placard(x < 0 ? 3 : 4)
    if (Math.abs(z) === 15 && Math.abs(x) < 20) return placard(z * dir > 0 ? 1 : z < 0 ? 0 : 2)
  } else if (x * dir < 0) {
    return placard(x < 0 ? 3 : 4)
  }
  const target = decks.findIndex(([, name]) => name === label)
  return target >= 0 ? placard(target) : placard(9, label)
}
export function hatch(door, light) {
  const { axis, w, d, x, z } = door,
    span = axis ? w : d,
    length = axis ? d : w
  const g = new T.Group(),
    b = new Parts(),
    half = span / 2
  const n = district(x, z),
    paint = decks[n][2]
  bulkhead(g, b, light, half, length, paint)
  b.box(frame, 0, 9.17, 0, span + 0.32, 7.63, length)
  for (let j = 0; j < 4; j++) {
    const u = ((j - 1.5) * length) / 4
    b.box(rail, 0, 5.4, u, span, 0.36, 1.13)
    b.box(rim, 0, 5.247, u, span * 0.53, 0.12, 0.369)
  }
  for (const dir of [-1, 1]) {
    const k = dir * (length / 2 + 0.23)
    for (const s of [-1, 1]) {
      const end = s * half
      b.box(rail, end, 2.64, k, 0.551, 5.28, 0.76)
      b.box(panel, end, 2.43, k, 0.426, 4.86, 0.801)
      b.box(paint, end, 1.2, k, 0.45, 0.659, 0.853)
      b.box(frame, end, 2.91, k, 0.325, 2.334, 0.871)
      b.box(0xccf4ff, end, 3.45, k + dir * 0.443, 0.071, 1.01, 0.048, 0, 0, 0, true)
      for (const [u, r, c] of [
        [0, 0.617, rail],
        [0.186, 0.407, rim],
        [0.22, 0.225, frame],
      ]) {
        connect(b, c, [end, 4.06, k + dir * u], [end - s * 1.341, 5.419, k + dir * u], r)
      }
      for (let j = 0; j < 6; j++) b.box(rim, end, 0.235 + 0.126 * j, k + dir * 0.437, 0.356, 0.046, 0.129)
    }
    b.box(rail, 0, 5.646, k, span + 1, 0.895, 0.995)
    b.box(paint, 0, 6.13, k, span + 1, 0.138, 1.076)
    b.box(0xaee6ff, 0, 5.191, k, span - 0.92, 0.062, 0.221, 0, 0, 0, true)
    const tag = destination(door, dir)
    tag.position.set(0, 5.69, k + dir * 0.51)
    tag.rotation.y = dir === 1 ? 0 : Math.PI
    tag.scale.set(Math.min(4.72, span - 0.4), 0.72, 1)
    g.add(tag)
    for (let j = 0; j < 6; j++) b.box(paint, (j - 2.5) * 0.43, 0.024, k, 0.227, 0.027, 0.366, 0, -0.53)
  }
  for (let j = 0; j < 2; j++) {
    b.box(rim, 0, 5.23, (j - 0.5) * 3, span, 0.27, 0.31)
    b.box(0xb1dcee, 0, 5.08, (j - 0.5) * 3, span * 0.684, 0.064, 0.228, 0, 0, 0, true)
  }
  g.add(light.dress(b.group()))
  return g
}
export function lock(door, light) {
  const w = door.axis ? door.w : door.d,
    b = new Parts()
  b.box(rail, 0, 3, 0, w, 6, 4.96)
  for (let j = 0; j < 8; j++) b.box(j === 2 ? orange : frame, 0, 0.36 + j * 0.701, 0, w - 0.09, 0.674, 5.09)
  for (const s of [-1, 1]) {
    b.box(rail, 0, 2.51, s * 2.56, w, 0.643, 0.094)
    for (let j = 0; j < 10; j++)
      b.box(0xf43c19, ((j - 4.5) * w) / 11, 2.51, s * 2.627, w / 24, 0.324, 0.051, 0, 0, -0.433, true)
  }
  return light.dress(b.group())
}
export function pendant(light, tex, length) {
  const g = new T.Group(),
    b = new Parts()
  b.tube(rail, 0, -length / 2, 0, 0.052, 0.042, length, 10)
  b.tube(orange, 0, -length + 0.409, 0, 0.094, 0.094, 0.468, 10)
  b.box(frame, 0, -length + 0.187, 0, 0.701, 0.261, 0.403)
  b.box(orange, 0, -length + 0.084, 0, 1.047, 0.143, 0.573)
  b.box(rail, 0, -length - 0.039, 0, 1.103, 0.158, 0.588)
  for (const dir of [-1, 1]) {
    b.box(rim, dir * 0.478, -length - 0.063, 0, 0.136, 0.395, 0.626)
    b.box(rail, dir * 0.486, -length - 0.068, 0, 0.075, 0.326, 0.636)
    b.box(rail, 0, -length - 0.266, dir * 0.252, 1.048, 0.056, 0.068)
  }
  for (let i = -2; i <= 2; i++) {
    b.box(rail, i * 0.181, -length + 0.154, 0, 0.092, 0.273, 0.531)
    b.box(rail, i * 0.181, -length - 0.269, 0, 0.022, 0.034, 0.521)
    for (const dir of [-1, 1]) b.box(rail, i * 0.181, -length - 0.173, dir * 0.247, 0.024, 0.201, 0.022)
  }
  const strip = new T.Mesh(
    new T.BoxGeometry(0.82, 0.136, 0.463),
    new T.MeshBasicMaterial({ color: 0xffe2af }),
  )
  strip.position.y = -length - 0.179
  const glow = halo(tex.halo, 0xffa957, 3, 0.71)
  glow.position.y = -length - 0.285
  g.add(light.dress(b.group()), glow, strip)
  return g
}
export function container(b, x, z, w, d, h, kind, details, light) {
  const horizontal = w > d
  const put = (c, a, y, v, W, H, D) =>
    b.box(c, x + (horizontal ? a : v), y, z + (horizontal ? v : a), horizontal ? W : D, H, horizontal ? D : W)
  const l = Math.max(w, d),
    r = Math.min(w, d)
  const color = kind === 'cargo' ? 0xad401e : 0x435c6b
  const casing = kind === 'cargo' ? 0xe76a2b : 0x68889b
  put(rail, 0, h / 2, 0, l, h, r * 0.924)
  // Recessed skins between the transverse locks keep cover within its collider.
  const n = Math.max(1, Math.round(l / 2.12)),
    span = (l - 0.36) / n
  for (let j = 0; j < n; j++) {
    const a = (j - (n - 1) * 0.5) * span
    put(color, a, h * 0.5, 0, span - 0.104, h * 0.76, r * 0.961)
    const skin = kind === 'cargo' ? 'freight' : kind === 'bunker' && j === 1 ? 'relay' : 'access'
    for (const s of [-1, 1]) {
      const off = s * r * 0.481
      const facing = horizontal ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2
      fit(
        details,
        light,
        skin,
        x + (horizontal ? a : off),
        h * 0.502,
        z + (horizontal ? off : a),
        (span - 0.244) / 1.66,
        h * 0.405,
        facing,
        Math.min(0.84, r * 0.161),
      )
      if (kind === 'cargo' && j % 3 === 1) {
        // Reinforced strapping on the central, load-bearing segment.
        for (const dir of [-1, 1]) {
          const shift = a + dir * span * 0.281
          const lip = s * (r * 0.494 + 0.057)
          put(rail, shift, h * 0.498, lip, span * 0.076, h * 0.843, 0.109)
          put(rim, shift, h * 0.516, lip + s * 0.061, span * 0.031, h * 0.701, 0.022)
          for (const y of [0.321, 0.691]) {
            put(frame, shift, y * h, lip + s * 0.087, span * 0.113, 0.148, 0.082)
            put(orange, shift, y * h, lip + s * 0.131, span * 0.063, 0.056, 0.025)
          }
        }
        const plate = s * (r * 0.494 + 0.131)
        put(rail, a, h * 0.56, plate, span * 0.412, 0.277, 0.043)
        const label = plate + s * 0.027
        marking(
          details,
          light,
          x + (horizontal ? a : label),
          h * 0.56,
          z + (horizontal ? label : a),
          span * 0.397,
          0.209,
          15,
          facing,
        )
      }
      if (j === 0 || j === n - 1) {
        const edge = s * (r * 0.5 + 0.006)
        const size = Math.min(span * 0.572, 1.242, h * 0.439)
        marking(
          details,
          light,
          x + (horizontal ? a : edge),
          h * 0.919,
          z + (horizontal ? edge : a),
          size,
          size * 0.25,
          j === 0 ? 12 : 11,
          facing,
        )
      }
    }
  }
  for (const s of [-1, 1]) {
    put(frame, 0, h * 0.086, s * (r * 0.5 - 0.088), l, h * 0.172, 0.176)
    put(frame, 0, h * 0.924, s * (r * 0.5 - 0.088), l, h * 0.152, 0.176)
    for (let j = 0; j <= n; j++) {
      const a = (j - n * 0.5) * span
      put(rail, a, h * 0.5, s * (r * 0.5 - 0.066), 0.227, h, 0.128)
      put(rim, a, h * 0.5, s * (r * 0.5 - 0.037), 0.079, h * 0.943, 0.076)
      for (const y of [0.11, 0.86]) {
        put(frame, a, h * y, s * (r * 0.5 - 0.046), 0.269, 0.164, 0.096)
        put(orange, a, h * y, s * (r * 0.5 - 0.03), 0.124, 0.059, 0.067)
      }
    }
    put(color, s * (l * 0.5 - 0.026), h * 0.5, 0, 0.069, h * 0.773, r * 0.794)
    const end = s * (l * 0.5 + 0.012)
    const facing = horizontal ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI
    const count = Math.max(1, Math.round(r / 2.12))
    for (let k = 0; k < count; k++) {
      const u = ((k - (count - 1) * 0.5) * r * 0.86) / count
      fit(
        details,
        light,
        kind === 'cargo' ? 'freight' : 'intake',
        x + (horizontal ? end : u),
        h * 0.504,
        z + (horizontal ? u : end),
        (r * 0.51) / count,
        h * 0.436,
        facing,
        0.395,
      )
    }
  }
}

// The processing equipment hangs above the traversal volume. Grounded
// machinery is represented by the same containers as the collision map.
function propagator(light, rand) {
  const b = new Parts(),
    g = new T.Group()
  const hue = 0xb8f482
  const lens = new T.Mesh(
    new T.CylinderGeometry(1.292, 1.292, 5.44, 42, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: light.time, dye: { value: new T.Color(hue) } },
      vertexShader: `varying vec3 n,v;varying vec2 st;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);
 n=normalMatrix*normal;v=-p.xyz;st=uv;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec3 n,v;varying vec2 st;uniform vec3 dye;uniform float time;
 void main(){
 float r=pow(1.-abs(dot(normalize(n),normalize(v))),3.);
 float end=pow(abs(st.y-.5)*2.,4.);
 float band=pow(.5+.5*sin(st.x*63.+st.y+time*.3),24.);
 float bead=pow(max(0.,cos(72.*st.x+sin(23.*st.y))*cos(84.*st.y-time*1.65)),23.);
 float density=.055+.137*band+.69*end+.88*r+.68*bead;
 gl_FragColor=vec4(dye*(.141+.78*density),density);
 #include <colorspace_fragment>
 }`,
    }),
  )
  lens.position.y = 8.11
  g.add(lens)
  for (const s of [-1, 1]) {
    for (const [r, h, d, c] of [
      [1.57, 0.291, 2.88, frame],
      [1.471, 0.166, 3.14, panel],
      [1.001, 0.71, 3.51, rail],
      [0.763, 1.44, 4.44, rim],
    ]) {
      if (s === -1 && d > 3.2) continue
      b.tube(c, 0, 8.11 + s * d, 0, r, r, h, 36)
    }
    b.tube(hue, 0, 8.11 + s * 2.68, 0, 1.376, 1.376, 0.106, 42, 0, true)
  }
  for (let j = 0; j < 8; j++) {
    const a = (tau * j) / 8,
      x = Math.sin(a),
      z = Math.cos(a)
    b.box(frame, x * 1.414, 8.11, z * 1.414, 0.141, 5.874, 0.132, 0, a)
    for (const s of [-1, 1]) {
      b.box(rim, x * 1.432, 8.11 + s * 2.508, z * 1.432, 0.227, 0.86, 0.215, 0, a)
      b.box(orange, x * 1.472, 8.11 + s * 2.287, z * 1.472, 0.244, 0.216, 0.191, 0, a)
    }
  }
  {
    const leaf = new T.SphereGeometry(1, 7, 5)
    for (let j = 0; j < 23; j++) {
      const a = j * 2.4
      const r = rand() * 0.67,
        h = rand() * 4.15 + 0.676
      const x = Math.sin(a) * r,
        z = Math.cos(a) * r
      b.tube(0x416531, x, 5.5 + h / 2, z, 0.022, 0.05, h, 6)
      for (let k = 0; k < 6; k++) {
        const t = k * 2.4 + a
        b.add(
          leaf,
          [0x669f32, 0x559448, 0x3d802b, 0x9aad38][(j + k) % 4],
          x + Math.cos(t) * 0.194,
          5.436 + h - 0.241 * k,
          z + Math.sin(t) * 0.194,
          0.161,
          0.51,
          0.063,
          0.62,
          t,
          0.645,
        )
      }
    }
    leaf.dispose()
    canopy(b, rand)
  }
  g.add(light.dress(b.group()))
  return g
}
function launch(light) {
  const b = new Parts()
  // Twin vacuum engines with inset turbine shrouds and a shielded cockpit.
  b.box(frame, 0, 0, 0, 3.67, 1.744, 7.372)
  b.box(panel, 0, 0.93, 0.43, 3.31, 0.421, 5.27)
  b.box(rail, 0, 0.68, -3.261, 2.916, 1.311, 2.97, -0.434)
  b.box(rim, 0, -0.39, -3.713, 3.04, 1.03, 3.66, -0.266)
  b.box(orange, 0, -0.25, -4.545, 1.391, 0.927, 1.621, -0.266)
  for (const s of [-1, 1]) {
    b.box(frame, 2.777 * s, 0, 0.226, 3.514, 0.532, 3.423, 0, 0, 0.127 * s)
    b.box(panel, 1.777 * s, -0.098, -1.454, 0.526, 1.361, 6.128)
    b.box(orange, 1.777 * s, -0.096, -2.44, 0.636, 1.446, 0.851)
    b.box(rim, s * 0.83, 1.166, -3.556, 0.136, 0.157, 2.65, -0.434)
    b.box(0x90e2ee, s * 1.46, -0.687, -5.05, 0.279, 0.102, 0.183, 0, 0, 0, true)
    for (const [z, r, d, c] of [
      [1.4, 1.064, 5.12, frame],
      [0.05, 1.111, 1.27, panel],
      [3.519, 1.156, 0.327, orange],
      [4.117, 0.922, 0.77, rail],
      [-1.06, 1.19, 0.37, rim],
      [-1.261, 0.977, 0.04, rail],
    ]) {
      b.tube(c, 3.897 * s, 0.229, z, r, r, d, 24, 0, false, Math.PI / 2)
    }
    for (let j = 0; j < 16; j++) {
      const a = (tau * j) / 16
      b.box(
        frame,
        3.897 * s + Math.sin(a) * 0.562,
        0.229 + Math.cos(a) * 0.562,
        -1.34,
        0.109,
        0.777,
        0.149,
        0,
        0,
        -a + 0.265,
      )
      b.box(
        0x56cdef,
        3.897 * s + Math.sin(a) * 0.732,
        0.229 + Math.cos(a) * 0.732,
        4.508,
        0.261,
        0.105,
        0.061,
        0,
        0,
        -a,
        true,
      )
    }
    b.tube(rim, 3.897 * s, 0.229, -1.35, 0.31, 0.247, 0.404, 20, 0, false, Math.PI / 2)
    b.box(rail, s * 2.14, 1.684, 2.94, 0.273, 2.81, 1.52, 0.371, 0, -0.283 * s)
  }
  return light.dress(b.group())
}
// Both platforms use the overhead crane track. The Uplink instruments sit
// in sprung yokes. The medical heads hang from paired stainless booms.
function servicePlatform(b, light, medical, paint) {
  const g = new T.Group()
  const accent = medical ? 0x3a9887 : paint
  const bulb = medical ? 0xc2ffec : 0x79cffa
  for (const [r, y, h, c] of [
    [2.691, 9.113, 3.737, rail],
    [2.85, 10.496, 0.352, frame],
    [2.812, 7.603, 0.616, accent],
    [2.736, 7.226, 0.176, panel],
    [2.403, 7.059, 0.231, rail],
    [2.199, 7.023, 0.129, bulb],
    [2.088, 6.99, 0.096, frame],
    [1.179, 6.935, 0.097, accent],
  ])
    b.tube(c, 0, y, 0, r, r, h, 64, 0, c === bulb)
  for (let j = 0; j < 24; j++) {
    const a = (j * tau) / 24
    const x = Math.sin(a),
      z = Math.cos(a)
    b.box(j % 3 === 0 ? accent : frame, x * 2.684, 9.163, z * 2.684, 0.58, 2.639, 0.235, 0, a)
    for (let k = 0; k < 5; k++) b.box(rail, x * 2.824, 8.11 + k * 0.147, z * 2.824, 0.441, 0.061, 0.045, 0, a)
    b.box(medical ? panel : rim, x * 1.598, 6.921, z * 1.598, 0.243, 0.093, 0.663, 0, a)
  }
  for (let j = 0; j < 6; j++) {
    const a = ((j + 0.5) * tau) / 6
    const x = Math.sin(a),
      z = Math.cos(a)
    const boom = new T.Group()
    boom.position.set(x * 3.446, 7.13, z * 3.446)
    boom.rotation.set(Math.PI / 2 - (medical ? 0.374 : 0.601), a, 0, 'YXZ')
    fit(boom, light, medical ? 'sterile' : 'sensor', 0, 0, 0, 0.831, 0.831, 0, 0.831)
    const lamps = new Parts()
    if (medical) {
      for (let i = 0; i < 7; i++) {
        const theta = (i * tau) / 6
        const r = i ? 0.412 : 0
        lamps.tube(
          bulb,
          r * Math.sin(theta),
          r * Math.cos(theta),
          0.627,
          0.118,
          0.118,
          0.034,
          24,
          0,
          true,
          Math.PI / 2,
        )
      }
    } else {
      lamps.tube(bulb, 0, 0, 1.201, 0.096, 0.096, 0.033, 16, 0, true, Math.PI / 2)
      for (let i = 0; i < 3; i++)
        lamps.box(bulb, (i - 1) * 0.101, -0.397, 0.796, 0.071, 0.047, 0.047, 0, 0, 0, true)
    }
    boom.add(light.dress(lamps.group()))
    g.add(boom)
    for (const s of [-1, 1]) {
      const u = s * 0.213
      const pt = (r, h) => [x * r + z * u, h, z * r - x * u]
      conduit(
        b,
        s > 0 ? rim : accent,
        [pt(2.626, 9.981), pt(3.351, 9.874), pt(3.826, 8.913), pt(3.423, 7.806), pt(3.416, 7.29)],
        0.117,
      )
      b.tube(rail, ...pt(3.419, 7.503), 0.193, 0.193, 0.206, 16)
    }
    if (!medical) {
      // Shielded receiver vanes with individually mounted feed lines.
      b.box(rail, x * 4.114, 9.114, z * 4.114, 1.473, 2.114, 0.233, 0, a)
      for (let k = 0; k < 5; k++) {
        b.box(
          k === 0 ? bulb : paint,
          x * 4.238,
          8.363 + k * 0.371,
          z * 4.238,
          1.34,
          0.281,
          0.089,
          0,
          a,
          0,
          k === 0,
        )
        b.box(rail, x * 4.3, 8.363 + k * 0.371, z * 4.3, 0.052, 0.281, 0.047, 0, a)
      }
      b.box(frame, x * 3.446, 9.612, z * 3.446, 0.291, 0.414, 1.535, 0, a)
    }
  }
  g.add(light.dress(b.group()))
  return g
}

export function machinery(light, place, rand, ceiling) {
  const animate = []
  const tank = propagator(light, rand),
    compressor = exchanger(light)
  for (const i of [-1, 1]) {
    for (let j = -1; j <= 1; j++) {
      const x = 5 + i * 7.16,
        z = 32 + j * 4.26
      place(tank, x, 0, z, j * 1.121, 1, ceiling, 54)
      light.fill(x, z, '#9ee766', 8, 6, 0.69, 5.1)
      // The lip faces the rack. Aim the grow lamp down through the hanging
      // fronds so its pool and their shadows fall along the service aisle.
      light.strip(x - i * 1.06, 5.086, z, 0xb1ec8a, 12.82, 18.93, Math.PI / 2, 0.754, 0.69)
    }
    const x = -5 + i * 8.61
    const unit = place(compressor, x, 8.09, -32, (-i * Math.PI) / 2, 1, ceiling, 60)
    for (const s of [-1, 1]) {
      const lamp = new T.Vector3(x - i * 2.129, 9.935, -32 + s * 4.914)
      animate.push(() => light.glint(lamp, 0x92ebff, 6.861, 9.23))
    }
    const wheel = unit.getObjectByName('impeller')
    const source = new T.Vector3(x - i * 1.19, 6.62, -32)
    light.fill(x - i * 1.51, -32, '#47c2fb', 9, 15, 0.79, 6.62, -i, 0)
    animate.push((t) => {
      wheel.rotation.z = i * t * 0.471
      light.glint(source, 0x54d5ff, 13.1, 27 + 1.17 * Math.sin(t * 11.3))
    })
  }
  const tug = launch(light)
  for (const [x, z, a] of [
    [-72, 31, 1.52],
    [76, -27, -1.33],
  ]) {
    const m = place(tug, x, 9.457, z, a, 1.28, ceiling, 67)
    animate.push((t) => {
      m.position.y = 9.216 + 0.124 * Math.sin(t * 0.911)
      m.rotation.z = Math.sin(0.65 * t) * 0.024
    })
    light.fill(x, z, '#77bce9', 15, 15, 0.72, 8.06)
  }
  for (const [x, z, paint] of [
    [-70, 0, 0xfda52a],
    [70, 0, 0xe95124],
    [-59, -28, 0x548ac7],
    [80, 33, 0xd6eae8],
  ]) {
    const b = new Parts()
    for (const s of [-1, 1]) {
      // Travelling crane feeds sag to different lengths under the rails.
      for (let i = 0; i < 4; i++) {
        const edge = s * (4.228 + i * 0.143)
        const low = 7.843 - i * 0.276
        conduit(
          b,
          [rail, paint, rail, rim][i],
          [
            [-10.94, 10.688, edge],
            [-9.492, low + 0.912, edge],
            [-7.585, low, edge],
            [-5.313, low + 0.524, edge],
            [-3.421, 10.621, edge],
          ],
          0.061,
        )
      }
      for (let i = 0; i < 3; i++) {
        const edge = s * (3.812 + i * 0.211)
        conduit(
          b,
          [rail, paint, rim][i],
          [
            [3.362, 10.511, edge],
            [4.36, 8.41, edge],
            [5.27, 7.932 - i * 0.249, edge],
            [6.913, 8.62, edge],
            [7.542, 10.817, edge],
          ],
          0.071,
        )
      }
      for (let j = -1; j <= 1; j += 2) {
        b.box(rail, j * 4.72, 10.047, s * 4.11, 2.211, 0.336, 0.573)
        b.box(z === 0 ? 0xffbc69 : 0xb0eaff, j * 4.72, 9.856, s * 4.11, 1.919, 0.07, 0.31, 0, 0, 0, true)
      }
      b.box(frame, 0, 11, 4.11 * s, 24, 1.05, 0.974)
      b.box(paint, 0, 10.61, 4.11 * s, 24, 0.452, 1.12)
      for (let j = -11; j < 12; j++) b.box(rail, j, 10.611, 4.11 * s, 0.177, 0.457, 1.135, 0, 0, -0.57)
      b.box(rail, s * 3.4, 10.72, 0, 0.372, 1.28, 9.83)
      for (const t of [-1, 1]) {
        b.tube(rim, s * 2.31, 9.37, t * 1.41, 0.071, 0.071, 4.859, 10)
        b.box(0xffcc73, s * 2.313, 7.092, t * 1.41, 0.28, 0.2, 0.31, 0, 0, 0, true)
      }
    }
    if (z === 0) {
      const beam = light.dress(b.group()),
        crate = new T.Group(),
        bin = new Parts()
      container(bin, 0, 0, 6.431, 4.056, 2.63, 'cargo', crate, light)
      crate.add(light.dress(bin.group()))
      crate.position.y = 6.62
      beam.add(crate)
      for (const s of [-1, 1]) {
        // Two narrow work lights under each crane. Leave the sides in shade.
        light.strip(x, 8.18, z + s * 3.852, 0xffae62, 14.62, 32.4, 0, 1.32, 0.79)
        const railLight = new Parts()
        railLight.box(frame, 0, 8.342, s * 3.852, 3.17, 0.221, 0.392)
        railLight.box(0xffce92, 0, 8.21, s * 3.852, 2.73, 0.061, 0.23, 0, 0, 0, true)
        for (const flank of [-1, 1]) railLight.box(rail, flank * 1.51, 9.274, s * 3.852, 0.078, 1.92, 0.162)
        beam.add(light.dress(railLight.group()))
      }
      place(beam, x, 0, z, 0, 1, ceiling, 56)
    } else {
      const medical = z > 0
      place(servicePlatform(b, light, medical, paint), x, 0, z, 0, 1, ceiling, 56)
      for (let i = 0; i < 3; i++) {
        const angle = ((i + 0.25) * tau) / 3
        const source = new T.Vector3(x + Math.sin(angle) * 4.406, 6.026, z + Math.cos(angle) * 4.406)
        animate.push(() => light.glint(source, medical ? 0x9be9c9 : 0x8cc5f8, 6.961, 9.06))
      }
    }
    light.fill(x, z, z === 0 ? '#ed8939' : '#65e3fd', 14, 13, 0.74, z === 0 ? 8.18 : 6.03)
  }
  return (t) => {
    for (const f of animate) f(t)
  }
}
