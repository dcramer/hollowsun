import { fitLamp } from './lamp.js'
import gauntlets from './art/gauntlets.js'
import * as T from '/three/build/three.module.min.js'
import { equipmentGLSL, finishGLSL } from './finish.js'
import { ink } from './fabrication.js'
import { enamel } from './enamel.js'

// Independent finish masks keep wear in the moving part's own space.
export const steel = enamel
steel.wrapS = steel.wrapT = T.RepeatWrapping
steel.anisotropy = 8
const iron = 0x242e3a,
  ebony = 0x10161f,
  blue = 0x495661,
  silver = 0x92a3aa,
  gold = 0xbb491c,
  brass = 0x596775,
  trim = 0xd1d7d4,
  wine = 0x2e3d4b,
  hide = 0x161f29,
  ivory = 0x79858a
const tmp = new T.Vector3(),
  turn = new T.Quaternion(),
  axis = new T.Vector3(0, 1, 0)

// Two masked channels in one texture. White digits indicate rounds in
// the current magazine. The smaller blue row is the reserve supply.
// Reload progress is a shader value, so it never invalidates the atlas.
function counter() {
  const face = document.createElement('canvas')
  face.width = 256
  face.height = 192
  const tex = new T.CanvasTexture(face)
  tex.anisotropy = 8
  const c = face.getContext('2d')
  let previous
  return {
    tex,
    display(ammo, reserve) {
      const value = reserve * 100 + ammo
      if (value === previous) return
      previous = value
      c.fillStyle = '#000'
      c.fillRect(0, 0, 256, 192)
      c.fillStyle = '#f00'
      c.font = '900 150px sans-serif'
      c.textAlign = 'center'
      c.fillText(String(ammo).padStart(2, '0'), 109, 119, 182)
      c.fillStyle = '#0f0'
      c.font = 'bold 60px monospace'
      c.fillText(String(reserve).padStart(3, '0'), 139, 178)
      c.beginPath()
      c.moveTo(58, 136)
      c.lineTo(71, 136)
      c.lineTo(45, 177)
      c.lineTo(32, 177)
      c.fill()
      tex.needsUpdate = true
    },
  }
}

export function finish() {
  const { tex, display } = counter()
  const material = new T.ShaderMaterial({
    uniforms: {
      gauge: { value: tex },
      charge: { value: 1 },
      load: { value: -1 },
      steel: { value: steel },
      transfers: { value: ink },
      directions: { value: Array.from({ length: 6 }, () => new T.Vector3(0, 1, 0)) },
      lamps: { value: Array.from({ length: 6 }, () => new T.Color(0)) },
      bounce: { value: new T.Color() },
      powered: { value: false },
      lampReturn: { value: null },
      reflected: { value: false },
      blast: { value: 0 },
      dampness: { value: 0 },
    },
    vertexShader: `
   attribute vec3 tint;
   attribute float coating;
   varying vec3 metal,rest,N,V,axis;
   varying float kind;
   
   void main(){
     metal=tint;kind=coating;
     rest=position*.0037; axis=abs(normal);
     vec4 p=modelViewMatrix*vec4(position,1.);
     V=-p.xyz; N=normalMatrix*normal;
     gl_Position=projectionMatrix*p;
   }`,
    fragmentShader: `
  ${finishGLSL}
  ${equipmentGLSL}
  uniform vec3 directions[6],lamps[6],bounce;
  uniform float blast,dampness;
  uniform sampler2D gauge;
  uniform bool powered,reflected;
  uniform float charge,load;
  uniform sampler2D lampReturn;
  varying vec3 metal,rest,N,V,axis;
  varying float kind;
  
  void main(){
    vec3 n=normalize(N),v=normalize(V);
    float ridge,rough;
    vec3 reflection;
    vec3 base=equipment(metal,axis,rest,kind,ridge,rough,reflection);
    // Droplets cling to the plates as the wearer leaves the rain.
    vec2 wet=vec2(rest.x+.91*rest.z,rest.y-.31*rest.z)*34.;
    vec2 seed=floor(wet);
    float bead=fract(sin(dot(seed,vec2(46.5,131.3)))*415.48);
    vec2 radial=fract(wet)-vec2(.53+.23*sin(bead*17.),.48+.28*cos(bead*44.));
    float lens=(1.-smoothstep(.01,.17*bead+.012,length(radial)))*smoothstep(.4,.81,bead)*dampness;
    lens*=1.-smoothstep(.8,.94,rough);
    ridge+=lens*.00043;
    n=reliefNormal(-V,n,ridge,1.);
    vec4 lobe=surfaceLobe(rough,.42,reflection);
    lobe=mix(lobe,vec4(1.1,1.1,1.1,66.),lens);
    float edge=pow(1.-clamp(dot(n,v),0.,1.),4.);
    vec3 outLight=base*bounce+edge*bounce*reflection*.071;
    for(int i=0;i<6;i++){
      vec3 d=directions[i];
      float line=pow(max(0.,dot(reflect(-v,n),d)),16.);
      outLight+=lamps[i]*(response(n,d,v,base,lobe)+line*(.012+.09*edge)*reflection*(1.-rough));
    }
    // Light returned from the actual surfaces struck by the moving cone.
    if(reflected){
      vec3 spill=vec3(0.);
      for(int j=0;j<5;j++){
        vec3 pos=texelFetch(lampReturn,ivec2(j,0),0).xyz;
        vec3 power=texelFetch(lampReturn,ivec2(j,1),0).rgb;
        vec3 l=pos+V;
        spill+=power*(base*.24+response(n,normalize(l),v,base,lobe))/(.7+dot(l,l)*.11);
      }
      outLight+=spill;
    }
    outLight=outLight/(1.+outLight*.61);
    if(powered&&abs(kind-8.)<.1)outLight+=vec3(.023,.564,.641);
    outLight+=blast*vec3(1.,.472,.144)*(.04+base)*(.11+max(0.,-n.z)*1.95);
    if(abs(kind-3.)<.1)outLight+=metal*.42;
    if(abs(kind-4.)<.1)outLight+=base*bounce*vec3(.16,.24,.67);
    bool cuff=abs(kind-5.)<.1&&axis.y>.8;
    bool panel=abs(kind-9.)<.1&&axis.z>.8;
    if(cuff||panel){
      vec2 uv=cuff?(rest.xz/.0037-vec2(0.,101.))/vec2(49.,-39.)+.5:
                    (rest.xy/.0037-vec2(-16.,25.))/vec2(43.,19.)+.5;
      vec2 mask=texture2D(gauge,uv).rg;
      vec3 cyan=vec3(.21,.819,.966);
      vec3 dye=charge<=.23?vec3(1.,.24,.043):cyan;
      float value=load>=0.?load:charge;
      float tick=floor(uv.y*10.);
      float bar=step(.828,uv.x)*step(uv.x,.94)*step(.185,fract(uv.y*10.))*step(fract(uv.y*10.),.92);
      float level=smoothstep(.009,.18,bounce.r+bounce.g+bounce.b);
      vec3 led=mask.r*dye+mask.g*vec3(.54,.734,.774);
      led+=bar*(load>=0.?vec3(1.,.64,.19):dye)*(tick<10.*value?1.:.092);
      // The wrist and rear display run on the suit battery in a blackout.
      outLight=outLight*.14+led*(.209+.197*level)*(panel?.83:1.);
    }
    gl_FragColor=vec4(outLight,1.);
  }`,
  })
  material.userData.display = (ammo, size, reserve, reload) => {
    display(ammo, reserve)
    material.uniforms.charge.value = ammo / size
    material.uniforms.load.value = reload
  }
  material.addEventListener('dispose', () => tex.dispose())
  return material
}
// Merge each rigid component once. All pieces in a component share a draw.
class Cast {
  constructor() {
    this.positions = []
    this.normals = []
    this.colors = []
    this.coating = []
    this.indices = []
  }
  add(shape, c, x, y, z, kind = 0, rot = null) {
    const { position, normal } = shape.attributes,
      n = this.positions.length / 3
    const color = new T.Color(c)
    for (let i = 0; i < position.count; i++) {
      tmp.fromBufferAttribute(position, i)
      if (rot) tmp.applyQuaternion(rot)
      const shade = 0.86 + (0.14 * tmp.y) / (1 + Math.abs(tmp.y))
      this.positions.push(tmp.x + x, tmp.y + y, tmp.z + z)
      tmp.fromBufferAttribute(normal, i)
      if (rot) tmp.applyQuaternion(rot)
      this.normals.push(tmp.x, tmp.y, tmp.z)
      this.colors.push(color.r * shade, color.g * shade, color.b * shade)
      this.coating.push(kind)
    }
    if (shape.index) for (const i of shape.index.array) this.indices.push(n + i)
    else for (let i = 0; i < position.count; i++) this.indices.push(n + i)
    shape.dispose()
  }
  box(c, x, y, z, w, h, d, r = 3, kind = 0, angle = 0) {
    const g = new T.BoxGeometry(w, h, d, 3, 3, 3)
    const a = g.attributes.position,
      b = g.attributes.normal
    const limit = Math.min(w, h, d) * 0.47
    r = Math.min(r, limit)
    for (let i = 0; i < a.count; i++) {
      tmp.fromBufferAttribute(a, i)
      const pts = [tmp.x, tmp.y, tmp.z],
        lengths = [w, h, d],
        n = []
      for (let j = 0; j < 3; j++) {
        const u = pts[j] / lengths[j],
          half = lengths[j] * 0.5
        n.push(Math.sign(u) * Math.max(0, (Math.abs(u) - 1 / 6) * 3))
        pts[j] = Math.sign(u) * (half - r)
      }
      tmp.set(...n).normalize()
      a.setXYZ(i, pts[0] + tmp.x * r, pts[1] + tmp.y * r, pts[2] + tmp.z * r)
      b.setXYZ(i, tmp.x, tmp.y, tmp.z)
    }
    this.add(g, c, x, y, z, kind, angle ? turn.setFromAxisAngle(tmp.set(1, 0, 0), angle) : null)
  }
  rod(c, a, b, r, r2 = r, kind = 0, segments = 24) {
    const d = tmp.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const g = new T.CylinderGeometry(r2, r, d.length(), segments)
    turn.setFromUnitVectors(axis, d.normalize())
    this.add(g, c, (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5, kind, turn)
  }
  tube(c, z1, z2, r, r2 = r, y = 0, x = 0, kind = 0) {
    this.rod(c, [x, y, z1], [x, y, z2], r, r2, kind, 40)
  }
  ring(c, x, y, z, r, d, arc = Math.PI * 2) {
    this.add(new T.TorusGeometry(r, d, 8, 48, arc), c, x, y, z)
  }
  bead(c, x, y, z, r, kind = 0) {
    this.add(new T.SphereGeometry(r, 10, 7), c, x, y, z, kind)
  }
  // Cast a faceted rim with a real aperture and rolled edges.
  hood(c, y, z, w, h, wall, depth, r) {
    const oct = (a, b, t) => {
      const path = new T.Shape()
      path.moveTo(-a + t, -b)
      for (const [x, v] of [
        [a - t, -b],
        [a, -b + t],
        [a, b - t],
        [a - t, b],
        [-a + t, b],
        [-a, b - t],
        [-a, -b + t],
      ])
        path.lineTo(x, v)
      path.closePath()
      return path
    }
    const frame = oct(w, h, r)
    frame.holes.push(oct(w - wall, h - wall, Math.max(1, r - wall * 0.63)))
    const g = new T.ExtrudeGeometry(frame, {
      depth,
      bevelSize: Math.min(1.3, wall * 0.18),
      bevelThickness: 1,
      bevelSegments: 2,
    })
    this.add(g, c, 0, y, z - depth * 0.5)
  }
  socket(x, y, z, r) {
    this.tube(0x0a1018, z, z + 0.76, r * 1.37, r * 1.3, y, x)
    this.rod(0x64727a, [x, y, z + 0.7], [x, y, z + 1.51], r, r, 0, 10)
    this.rod(ebony, [x, y, z + 1.5], [x, y, z + 1.67], r * 0.59, r * 0.59, 0, 6)
  }
  form(material) {
    const g = new T.BufferGeometry()
    for (const [key, values, size] of [
      ['position', this.positions, 3],
      ['normal', this.normals, 3],
      ['tint', this.colors, 3],
      ['coating', this.coating, 1],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(values, size))
    g.setIndex(this.indices)
    return new T.Mesh(g, material)
  }
}

// One Blender glove, reflected across the grip for the opposite hand.
// Bake the reflection into the geometry so every animation keeps its
// usual local axes. The pressure sleeve is also used on remote actors.
function garment(material, [count, payload], side, field, sleeve = false) {
  const glass = sleeve && !field
  const vertices = glass ? count + 4 : count
  const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  const positions = new Float32Array(vertices * 3),
    normals = new Float32Array(vertices * 3)
  const tint = new Float32Array(vertices * 3),
    coating = new Float32Array(vertices)
  const color = new T.Color()
  for (let i = 0; i < count; i++) {
    const base = i * 14
    for (let j = 0; j < 3; j++) {
      const axis = j === 0 ? side : 1
      positions[i * 3 + j] = (axis * view.getInt16(base + j * 2, true)) / 60
      normals[i * 3 + j] = (axis * view.getInt8(base + 10 + j)) / 127
    }
    color.setRGB(bytes[base + 6] / 255, bytes[base + 7] / 255, bytes[base + 8] / 255, T.SRGBColorSpace)
    color.toArray(tint, i * 3)
    const finish = bytes[base + 9]
    coating[i] = finish === 5 ? 0 : finish
  }
  let indices = new Uint16Array(bytes.buffer, 14 * count)
  if (glass) {
    // The decimated Blender glass has uneven normals. A planar emitter
    // inside its bevel keeps a diagonal facet from slicing through a digit.
    positions.set([-24, 90.54, 82, -24, 90.54, 120, 24, 90.54, 120, 24, 90.54, 82], 3 * count)
    for (let i = count; i < vertices; i++) {
      normals[i * 3 + 1] = 1
      coating[i] = 5
    }
    const triangles = new Uint16Array(indices.length + 6)
    triangles.set(indices)
    triangles.set([count, count + 1, count + 2, count, count + 2, count + 3], indices.length)
    indices = triangles
  }
  if (side < 0)
    for (let i = 0; i < indices.length; i += 3) {
      const first = indices[i]
      indices[i] = indices[i + 2]
      indices[i + 2] = first
    }
  const g = new T.BufferGeometry()
  for (const [key, values] of [
    ['position', positions],
    ['normal', normals],
    ['tint', tint],
    ['coating', coating],
  ]) {
    g.setAttribute(key, new T.BufferAttribute(values, key === 'coating' ? 1 : 3))
  }
  g.setIndex(new T.BufferAttribute(indices, 1))
  g.normalizeNormals()
  return new T.Mesh(g, material)
}
export function arms(material, field = false) {
  const offset = field ? 2 : 0
  return {
    left: garment(material, gauntlets[offset], -1, field),
    right: garment(material, gauntlets[offset], 1, field),
    sleeve: garment(material, gauntlets[offset + 1], 1, field, true),
  }
}
export function primary(material, k) {
  const b = new Cast(),
    slide = new Cast(),
    mag = new Cast(),
    tab = new Cast()
  const tint = [hide, wine, ivory, hide, iron][k],
    steel = [blue, ebony, silver, iron, blue][k]
  const barrel = [-614, -604, -504, -610, -664][k]
  const bore = [21, 49, 20, 13, 29][k]
  const grip = [-319, -306, -261, -309, -341][k]
  const receiver = [-215, -234, -202, -170, -250][k]
  const end = [155, 163, 143, 106, 124][k]
  const mass = [46, 66, 42, 35, 60][k]
  const z = (end + receiver) * 0.5
  const w = end - receiver
  b.box(iron, 0, -11, z, mass * 1.88, 2 * mass, w, 9)
  b.box(ebony, 0, 27, z, mass * 1.65, 17, w - 5, 4)
  for (const side of [-1, 1]) {
    const x = mass * side
    b.box(steel, x * 0.905, 0, z, 15, 64, w - 16, 6, 1)
    b.box(ebony, x, 13, z, 11, 29, w - 53, 5)
    b.box(silver, x * 1.04, 13, z, 9, 12, w - 76, 2)
    b.box(ivory, x, -6, 90, 13, 71, 99, 7)
    b.box(gold, x * 1.04, -6, 73, 13, 71, 19, 3)
    b.box(iron, x + side * 6.2, 4, 110, 3, 32, 47, 1)
    b.box(ebony, x + side * 7.6, 9, 110, 1.3, 17, 39, 0.55, 6)
    for (const v of [93, 126]) {
      b.rod(0x90989c, [x + side * 7, -6, v], [x + side * 9, -6, v], 2.1, 2.1, 0, 8)
      b.rod(0x0e141a, [x + side * 9, -6, v], [x + side * 9.5, -6, v], 1.1, 1.1, 0, 6)
    }
    b.box(iron, x * 0.864, 32, z, 11, 13, w - 34, 2)
  }
  for (let j = 0; j < 14; j++) b.box(blue, 0, 39, receiver + 16 + j * 14, 64, 8, 9, 2)
  b.box(tint, 0, -42, 188, mass * 1.53, 89, 175, 10, 1)
  b.box(tint, 0, -92, 30, 63, 132, 65, 10, 1, 0.22)
  for (let i = 0; i < 2; i++) {
    const dir = i ? 1 : -1
    b.box(ebony, dir * mass, -29, z, 7, 9, w - 25, 2)
    for (const j of [-1, 1]) b.bead(brass, dir * (mass + 6), j * 19, end - 38, 3)
    for (let j = 0; j < 6; j++) {
      const u = receiver + 22 + j * 21
      b.box(ebony, dir * mass, 3, u, 6, 18, 11, 3)
    }
  }
  for (const p of [receiver + 5, end - 12]) {
    b.box(brass, 0, -9, p, mass * 1.96, mass * 2.2, 11, 3)
    for (const i of [-1, 1]) b.bead(gold, i * mass, 0, p, 4.4)
  }
  b.tube(steel, barrel, receiver + 20, bore, bore + 3, 0, 0, 1)
  b.tube(ebony, barrel + 8, barrel + 68, bore + 4)
  b.tube(blue, grip - 88, receiver + 12, bore + 11, bore + 13, 0, 0, 1)
  b.box(tint, 0, -29, grip, 76, 51, 176, 8, 1)
  const housing = barrel + 115,
    run = receiver - housing + 6
  b.box(iron, 0, 1, housing + run / 2, 78, 81, run, 11)
  for (const s of [-1, 1]) {
    b.box(k === 2 ? blue : 0x909488, s * 38, 0, housing + run / 2, 16, 73, run - 15, 7)
    b.box(gold, s * 39, 0, housing + 47, 17, 74, 28, 4)
    for (let j = 0; j < 8; j++) {
      b.box(ebony, s * 46, 5, housing + 78 + j * 17, 3, 41, 10, 2, 0.16)
    }
  }
  for (let j = 0; j < 8; j++) b.box(brass, 0, 44, housing + run * 0.075 + j * run * 0.109, 41, 7, 12, 2)
  b.tube(iron, barrel + 2, barrel + 82, bore + 7, bore + 7)
  for (let j = 0; j < 5; j++) b.tube(brass, barrel + 10 + j * 13, barrel + 16 + j * 13, bore + 8, bore + 8)
  slide.box(ebony, 0, 37, -84, 37, 13, 150, 4)
  slide.box(silver, 0, 42, -74, 20, 5, 137, 2)
  slide.rod(iron, [-mass + 3, 14, -61], [-mass - 31, 19, -61], 8)
  slide.rod(iron, [-mass - 24, 19, -61], [-mass - 43, 19, -61], 12, 10, 0, 10)
  for (let j = 0; j < 5; j++)
    slide.rod(
      j === 4 ? gold : blue,
      [-mass - 24 - 4 * j, 19, -61],
      [-mass - 26 - 4 * j, 19, -61],
      12.4,
      12.4,
      0,
      10,
    )
  const sight = [75, 81, 68, 69, 77][k]
  if (k === 3) {
    for (const u of [-109, 31]) b.box(gold, 0, 46, u, 27, 39, 13)
    b.tube(ebony, -195, 143, 24, 24, sight)
    b.tube(steel, -202, -118, 42, 26, sight)
    b.tube(iron, 48, 150, 27, 52, sight)
    for (const [u, r] of [
      [-200, 42],
      [-112, 28],
      [48, 29],
      [141, 51],
      [152, 52],
    ]) {
      b.ring(gold, 0, sight, u, r, 3)
      b.ring(brass, 0, sight, u + 4, r, 2)
    }
    b.tube(0x101527, 150, 151, 51, 51, sight, 0, 4)
    for (let j = 0; j < 25; j++)
      b.bead(brass, 47 * Math.sin(j * 0.252), sight + 47 * Math.cos(j * 0.252), 153, 2)
  } else {
    b.hood(ebony, sight, 19, 36, 31, 8, 39, 14)
    b.hood(0x475560, sight, 28, 37, 32, 5.5, 16, 14)
    b.hood(iron, sight, 41, 36.5, 31.5, 8, 6, 14)
    b.hood(0x768592, sight, 44, 30.4, 25.4, 1.35, 1, 11)
    b.hood(ebony, sight, 45, 29, 24, 2, 1, 10)
    for (const side of [-1, 1]) {
      b.box(iron, side * 32, sight - 15, 15, 11, 40, 46, 3)
      b.box(ebony, side * 31.5, sight, 45, 7, 13, 3, 2)
      b.box(0x3bcfcc, side * 31, sight, 47, 4.9, 7, 2, 1, 3)
      b.box(iron, side * 14, sight - 14, barrel + 79, 5, 32, 12, 2)
      for (const sy of [-1, 1]) b.socket(side * 30, sight + sy * 15, 44, 2.21)
      for (let i = 0; i < 6; i++) b.box(ebony, side * 37.1, sight - 9, 2 + i * 6.5, 3, 21, 3, 1)
    }
    for (let j = 0; j < 9; j++) b.box(blue, 0, sight + 31, 2 + j * 4.3, 25, 2.6, 2, 0.6)
    b.box(iron, 0, sight - 31, 17, 81, 11, 74, 3)
    for (const [x, r, c] of [
      [-32, 14, ebony],
      [-42, 16, brass],
      [-45, 15, iron],
      [-50, 12, ebony],
    ]) {
      b.rod(c, [x, sight - 3, 15], [x - 5, sight - 3, 15], r, r, 0, 24)
    }
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12
      b.rod(
        blue,
        [-45, sight - 3 + 15 * Math.sin(a), 15 + 15 * Math.cos(a)],
        [-50, sight - 3 + 15 * Math.sin(a), 15 + 15 * Math.cos(a)],
        1.09,
        1.09,
        0,
        5,
      )
    }
    b.box(iron, 0, 26, barrel + 79, 34, 49, 22, 4)
    b.rod(iron, [0, 38, barrel + 79], [0, sight - 2, barrel + 79], 3, 1.7)
    b.bead(0xff7923, 0, sight - 3, barrel + 79, 1.95, 3)
  }
  // Scalloped sidewalls, ridged spine and inset service cover.
  for (const sign of [-1, 1]) {
    b.box(ebony, sign * mass, 21, -87, 14, 36, 140, 6)
    b.box(steel, sign * mass, 34, -92, 17, 9, 136, 3)
    for (let i = 0; i < 8; i++) {
      const u = 51 + i * 13
      b.box(iron, sign * mass, 7, u, 15, 41, 10, 3, 0, 0.21)
      b.box(blue, sign * (mass + 0.7), 32, u - 2, 12, 6, 7, 1)
    }
    for (let i = 0; i < 4; i++) {
      const u = housing + 27 + i * 42
      b.box(0x293540, sign * 44, 25, u, 9, 11, 39, 3)
      b.rod(ebony, [sign * 43, 20, u], [sign * 49, 20, u], 5, 5, 0, 10)
      b.rod(brass, [sign * 49, 20, u], [sign * 50, 20, u], 3, 3, 0, 6)
    }
    for (let i = 0; i < 5; i++) b.box(steel, sign * 41, -19, housing + 52 + i * 23, 17, 7, 19, 2)
  }
  b.box(0x1c2630, 0, 38, 102, 68, 12, 98, 4)
  for (let i = 0; i < 9; i++) {
    b.box(i === 5 ? blue : iron, 0, 46, 62 + i * 10, 48, 9, 7, 2)
    b.box(ebony, 0, 50, 62 + i * 10, 13, 3, 6, 1)
  }
  b.box(blue, 0, 12, end, 62, 46, 12, 5)
  b.box(ebony, 0, 13, end + 6, 52, 33, 7, 4)
  for (const s of [-1, 1]) b.socket(s * 18, 12, end + 10, 3.84)
  // Recess the rear repeater below the physical sight. It remains in
  // view while the support arm reaches out of frame to exchange cells.
  const tail = Math.max(end, 151) + 8
  b.box(iron, -16, 25, tail, 55, 28, 13, 4)
  b.box(ebony, -16, 25, tail + 6, 49, 24, 5, 2)
  b.box(0x06111a, -16, 25, tail + 9, 44, 20, 2, 1, 9)
  for (const x of [-41, 9]) b.socket(x, 25, tail + 6, 1.44)
  const ammo = [-157, -149, -109, -94, -153][k]
  if (k === 1 || k === 4) {
    mag.rod(iron, [-84, -103, ammo], [84, -103, ammo], 80)
    for (const i of [-1, 1]) {
      mag.rod(brass, [i * 74, -103, ammo], [i * 86, -103, ammo], 83)
      mag.rod(wine, [i * 86, -103, ammo], [i * 89, -103, ammo], 77, 77, 1)
      for (let j = 0; j < 16; j++) {
        const y = Math.sin(j * 0.393),
          u = Math.cos(j * 0.393)
        mag.bead(gold, i * 88, -103 + 72 * y, ammo + 72 * u, 3)
      }
    }
  } else {
    mag.box(iron, 0, -116, ammo, 56, 142, 71, 5, 1, 0.074)
    mag.box(gold, 0, -184, ammo - 5, 60, 9, 77, 2)
    for (const i of [-1, 1])
      for (let j = 0; j < 3; j++) mag.box(ebony, i * 28, -117, ammo - 21 + j * 19, 4, 108, 7, 2, 1, 0.074)
  }
  if (k === 1) {
    b.tube(wine, barrel, barrel + 101, 62, 48, 0, 0, 1)
    for (let j = 0; j < 5; j++) b.box(0xff5013, -62, 2, -230 + j * 19, 3, 29, 6, 1, 3)
    b.rod(brass, [-62, 34, -22], [-80, 34, -22], 29, 29, 1)
  } else if (k === 2) {
    b.tube(0x155537, -167, -128, 25, 26, -46, -49)
    for (let j = 0; j < 4; j++) b.ring(brass, -49, -46, -166 + j * 11, 27, 2)
  } else if (k === 4) {
    for (let j = 0; j < 6; j++) slide.tube(brass, -70, -8, 8, 8, 33 - j * 17, -65)
  } else {
    tab.box(wine, 0, -65, 0, 4, 134, 42, 1, 2)
    tab.rod(gold, [-5, -38, 0], [0, -38, 0], 16, 16, 1)
    for (const i of [-1, 1]) tab.box(gold, -3, -65, i * 17, 2, 129, 2, 1)
    b.box(0x36626c, -mass, 2, -18, 3, 4, 50, 1, 3)
  }
  const lamp = fitLamp(b, housing + 15)
  const shell = b.form(material)
  shell.add(lamp)
  return {
    case: shell,
    lamp,
    slide: slide.form(material),
    mag: mag.form(material),
    tab: tab.form(material),
    mass,
    grip,
    sight,
    ammo,
    barrel,
  }
}

// The magnified sight is an open eyepiece. The tip of its physical front
// post lies on the optical axis. Leave the glass free of screen-space marks.
export function eyepiece(material) {
  const b = new Cast()
  b.ring(ebony, 0, 0, 0, 89, 8.6)
  b.ring(steel, 0, 0, 4, 87, 4.2)
  b.ring(brass, 0, 0, 7, 86, 1.55)
  b.ring(iron, 0, 0, 2, 82, 2.1)
  b.ring(gold, 0, 0, 4, 81, 0.58)
  for (let i = 0; i < 52; i++) {
    const a = (i * Math.PI) / 26
    b.bead(i % 13 ? brass : gold, 84 * Math.sin(a), 84 * Math.cos(a), 7, i % 13 ? 0.44 : 1.06)
  }
  b.rod(ebony, [0, -88, -1], [0, -18, -1], 2.24, 0.72)
  b.rod(iron, [0, -18, -1], [0, 0, -1], 0.72, 0.15)
  b.bead(0x915d2e, 0, -0.35, -1, 0.36, 3)
  return b.form(material)
}
