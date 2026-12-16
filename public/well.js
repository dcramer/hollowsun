import * as T from '/three/build/three.module.min.js'
import { Parts } from './models.js'
import { actorSight } from './vision.js'
import { textureAsset } from './assets.js'
import { progress } from './fieldworks.js'
import { colors as teams } from './world.js'

const models = new Map()
function geometry(key) {
  if (models.has(key)) return models.get(key)
  const b = new Parts(),
    frame = 0x384658,
    white = 0xd9d6c9,
    black = 0x172032,
    orange = 0xdb591d
  const count = key === 'base' ? 48 : 12
  const slots = []
  function push(value, fn) {
    const start = b.data[0].length / 6
    fn()
    slots.push([start, b.data[0].length / 6, value])
  }
  for (let j = 0; j < count; j++) {
    const a = (j * Math.PI * 2) / count,
      x = Math.sin(a),
      z = Math.cos(a)
    const box = (c, y, r, w, h, d, signal = false) => {
      const emit = () => b.box(c, x * r, y, z * r, w, h, d, 0, a)
      if (signal) push((j + 0.5) / count, emit)
      else emit()
    }
    if (key === 'base') {
      box(frame, 0.052, 1.521, 0.189, 0.094, 1.116)
      box(black, 0.105, 1.406, 0.172, 0.041, 0.115)
      box(j % 3 === 0 ? orange : white, 0.104, 1.952, 0.221, 0.048, 0.226)
      box(white, 0.147, 1.826, 0.203, 0.027, 0.046, true)
      box(black, 0.153, 1.992, 0.047, 0.011, 0.064)
      if (j % 4 === 0) box(frame, 0.149, 2.063, 0.356, 0.086, 0.249)
    } else if (key === 'grips') {
      box(black, 0.524, 0.849, 0.359, 0.914, 0.226)
      box(j % 2 === 0 ? white : frame, 0.633, 0.981, 0.265, 0.626, 0.179)
      box(orange, 0.769, 0.989, 0.284, 0.102, 0.192)
      box(white, 1.063, 0.858, 0.342, 0.214, 0.311)
    } else if (key === 'veins') {
      for (let i = 0; i < 7; i++)
        b.tube(
          0x873b31,
          x * (0.451 + i * 0.213),
          0.183,
          z * (0.451 + i * 0.213),
          0.277 - i * 0.032,
          0.178,
          0.514 - i * 0.05,
          9,
          a,
        )
    } else if (key === 'housing') {
      box(black, 0.431, 0.548, 0.289, 0.641, 0.23)
      box(j % 3 ? frame : orange, 0.377, 0.715, 0.287, 0.414, 0.186)
      box(white, 0.757, 0.505, 0.222, 0.119, 0.217)
      box(white, 0.622, 0.641, 0.179, 0.069, 0.062, true)
      box(black, 0.238, 1.039, 0.239, 0.127, 0.453)
      for (let i = 0; i < 4; i++) box(frame, 0.27, 1.002 + i * 0.082, 0.226, 0.112, 0.041)
    } else {
      box(frame, 0, 0.432, 0.211, 0.097, 0.098)
      box(white, 0, 0.485, 0.138, 0.053, 0.012, true)
    }
  }
  if (key === 'base' || key === 'housing') {
    const r = key === 'base' ? 1.627 : 0.571

    b.tube(black, 0, key === 'base' ? 0.056 : 0.414, 0, r, r, key === 'base' ? 0.1 : 0.613, 48)
  }
  const geo = b.group().children[0].geometry
  const pane = new Float32Array(geo.attributes.position.count).fill(-1)
  for (const [start, end, value] of slots) pane.fill(value, start, end)
  geo.setAttribute('pane', new T.BufferAttribute(pane, 1))
  models.set(key, geo)
  return geo
}
const plate = textureAsset('deckplate')
plate.wrapS = plate.wrapT = T.RepeatWrapping
plate.anisotropy = 4
const pores = textureAsset('service')
pores.wrapS = pores.wrapT = T.RepeatWrapping
pores.anisotropy = 4
const amber = new T.Color(0xff892f)
const tint = teams.map((c) => new T.Color(c))
function casting(uniforms) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.19 })
  m.customProgramCacheKey = () => 'socket'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader =
      'attribute float pane; varying float lit; varying vec3 objectPos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    objectPos=position; lit=pane;
    #include <begin_vertex>`,
      )
    s.fragmentShader =
      'uniform sampler2D plate,pores; uniform vec3 ownership; uniform float linked,heat; varying float lit; varying vec3 objectPos;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 at=objectPos.xz+objectPos.y*vec2(.47,.72);
      float patina=texture2D(plate,at*1.28).r;
      float fleck=texture2D(plate,at*5.8).g;
      float pit=texture2D(pores,at*.78).r;
      float chip=texture2D(pores,at*3.6).g;
      float verdigris=smoothstep(.46,.72,(pit+patina)*.5);
      diffuseColor.rgb*=clamp(.52*patina+.39*fleck+.68*pit+.41*chip+.12,.16,1.18);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.bgr*vec3(.24,.51,.38),verdigris*.77);
      
      if(lit>0.) diffuseColor.rgb*=.14;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      float bump=.0043*patina+.0018*fleck+.008*pit+.003*chip;
      normal=reliefNormal(-vViewPosition,normal,bump,1.);`,
        )
    actorSight(s, false)
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      outgoingLight*=.84;
      // The captured sun warms only the inside of its cradle.
      float nearShell=1.-smoothstep(.36,1.25,length(objectPos-vec3(0.,1.,0.)));
      if(objectPos.y>.14) outgoingLight+=diffuseColor.rgb*heat*nearShell*mix(vec3(1.,.24,.04),ownership,linked)*.49;
      if(lit>0.) outgoingLight+=mix(vec3(1.,.19,.017),ownership,step(lit,linked))*heat*(.21+.92*patina);
      #include <opaque_fragment>`,
    )
  }
  return m
}
const shell = new T.CylinderGeometry(0.262, 0.288, 0.631, 40, 4)
function heart(uniforms) {
  return new T.Mesh(
    shell,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 p,eye;
    void main(){
      p=position;
      vec4 at=modelMatrix*vec4(position,1.);
      eye=(cameraPosition-at.xyz)*mat3(modelMatrix);
      gl_Position=projectionMatrix*viewMatrix*at;
    }`,
      fragmentShader: `
    varying vec3 p,eye;
    uniform sampler2D plate;
    uniform vec3 ownership;
    uniform float linked,heat,age;
    void main(){
      vec3 n=normalize(p);
      vec2 uv=n.xz+vec2(n.y*.47,n.y*.72);
      float seam=texture2D(plate,uv*.68).g;
      float flake=texture2D(plate,uv*1.2+seam*.04).b;
      float magma=texture2D(plate,uv*.65+age*vec2(.017,-.024)).r;
      float rim=1.-max(0.,dot(n,normalize(eye)));
      float fissure=abs(n.y+n.x*.24+.11*(.5-seam)+.06*sin(n.z*12.+n.y*16.));
      float vein=(.14+.86*linked)*exp(-55.*fissure);
      vec3 coal=vec3(.044,.027,.018)*pow(flake,2.)*(.5+.5*n.y);
      vec3 tint=mix(vec3(.96,.371,.031),ownership,linked);
      float fire=.245+.368*pow(rim,3.)+.71*pow(.5+.5*sin(93.*p.y-age*4.),5.)+vein;
      gl_FragColor=vec4(heat*(coal+tint*fire+vec3(1.,.7,.42)*pow(rim,14.)),1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
}

export function well(index) {
  const uniforms = {
    pores: { value: pores },
    plate: { value: plate },
    ownership: { value: new T.Color() },
    linked: { value: 0 },
    heat: { value: 0 },
    age: { value: 0 },
  }
  const metal = casting(uniforms),
    group = new T.Group()
  function add(key) {
    const m = new T.Mesh(geometry(key), metal)
    m.receiveShadow = true
    m.castShadow = key !== 'base'
    group.add(m)
    return m
  }
  add('base')
  const cradle = add('housing'),
    inner = add('encoder'),
    outer = add('encoder'),
    core = heart(uniforms)
  group.add(core)
  const jaws = add('grips'),
    tendons = add('veins')
  outer.scale.setScalar(1.21)
  const height = 0.997
  function update(point, rig, time, active) {
    const value = point.value || 0
    uniforms.ownership.value.copy(value > 0 ? tint[1] : value < 0 ? tint[0] : amber)
    uniforms.linked.value = Math.abs(value)
    const phase = time + index * 3.853
    uniforms.age.value = phase
    uniforms.heat.value = active
      ? (0.79 + 0.12 * Math.sin(phase * 2.1)) * (point.contested ? 0.62 + 0.36 * Math.cos(phase * 9) : 1)
      : 0
    // Leave the same paving in place during assembly. The sockets fill
    // from the floor upwards and stop moving when a rig loses power.
    jaws.visible = !!rig && !rig.t
    tendons.visible = !!rig && !!rig.t
    cradle.visible = inner.visible = outer.visible = core.visible = !point.rig
    if (rig) {
      const fraction = progress(rig)
      jaws.position.y = -1.32 * (1 - T.MathUtils.smoothstep(fraction, 0, 0.55))
      tendons.scale.setScalar(0.34 + 0.66 * T.MathUtils.smoothstep(fraction, 0.03, 0.78))
      if (active && !rig.build) tendons.scale.y *= 1 + 0.054 * Math.sin(phase * 3)
      return
    }
    const float = height + (active ? 0.035 * Math.sin(phase * 1.65) : 0)
    core.position.y = inner.position.y = outer.position.y = float
    // Avoid a discontinuity in the alignment of the bands at capture.
    const turn = phase * 0.14
    inner.rotation.y = turn
    inner.position.y += 0.188
    outer.rotation.y = -turn * 0.73
    outer.position.y -= 0.137
    core.rotation.y = -turn
    cradle.rotation.y = (Math.abs(value) * Math.PI) / 6
  }
  return { group, update }
}
