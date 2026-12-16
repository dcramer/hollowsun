import * as T from '/three/build/three.module.min.js'
import kit from './art/colony.js'
import { growthGLSL, tissueGLSL } from './tissue.js'
import { sightGLSL } from './vision.js'
import { groundAt } from './layout.js'
import { charge, cell } from './scouting.js'

// A single sculpt has an axial coordinate per artery, a tissue id and
// a transverse coordinate. The same assets can attach to any mounting face.
function anatomy(name) {
  const [n, encoded] = kit[name]
  const bytes = Uint8Array.from(atob(encoded), (s) => s.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  const geo = new T.BufferGeometry(),
    vertices = new Float32Array(n * 3),
    skin = new Float32Array(n * 3)
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      vertices[i * 3 + k] = view.getInt16(i * 9 + k * 2, true) * 0.0001
      skin[i * 3 + k] = bytes[i * 9 + 6 + k] / (k ? 255 : 1)
    }
  geo.setAttribute('position', new T.BufferAttribute(vertices, 3))
  geo.setAttribute('tissue', new T.BufferAttribute(skin, 3))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer.slice(n * 9)), 1))
  geo.computeVertexNormals()
  return geo
}
const varyings = `
  varying vec3 sampleWorld,dermis,organ;
  varying float volume;
`
function skin(uniforms, kind) {
  return new T.ShaderMaterial({
    uniforms: kind === 'RUNNER' ? { ...uniforms, vigor: { value: 1 } } : uniforms,
    defines: { [kind]: 1, STATION: 1 },
    vertexShader: `
      ${varyings}
      uniform float echoTime;
      uniform sampler2D powerMap,tendons;
      uniform vec2 sizeXZ;
      ${growthGLSL}
      #ifndef SHEET
      attribute vec3 tissue;
      #endif
      void main(){
        mat4 transform=modelMatrix;
        #ifdef USE_INSTANCING
          transform=instanceMatrix;
        #endif
        vec3 axis=normalize(transform[2].xyz);
        vec3 local=position;
        vec3 q=(transform*vec4(position,1.)).xyz;
        float beat=systole(q);
        float sap=tissueAt(q,axis);
        #ifdef SHEET
          vec3 vein=textureLod(tendons,q.xz*.173,3.).rgb;
          float ridge=sin(q.x*2.42+sin(q.z*1.51)+vein.g*1.46)+sin(q.z*2.92+sin(q.x*2.02));
          local.z=(.017+vein.r*.119+.033*exp(-abs(ridge)*3.7)+.012*beat)*smoothstep(.14,.83,sap)-.002;
          volume=sap;
          organ=vec3(0.);
        #else
          organ=tissue;
          #ifdef RUNNER
            volume=1.;
          #else
            float anchor=tissueAt(transform[3].xyz,axis);
            float stage=smoothstep(.082,.61,anchor-transform[3].y*.091);
            float asymmetry=dot(transform[3].xz,vec2(.31,.63));
            local.xy+=.049*length(position.xy)*sin(position.yx*4.7+asymmetry);
            float fed=sap-max(0.,q.y-.28)*.109;
            float extension=smoothstep(.04,.57,fed);
            volume=stage*extension;
            // Bury thick roots only after the tiny searching tips die back.
            local.z=local.z*volume+.045*volume-(1.-volume)*.065;
          #endif
          float sac=1.-step(.1,abs(tissue.x-3.));
          local.z*=1.+beat*(.067+sac*.146);
          local.xy+=normal.xy*beat*(.004+sac*.012);
          local.xy+=normal.xy*.0027*sin(position.z*63.+echoTime*2.+position.x*16.);
        #endif
        sampleWorld=(transform*vec4(local,1.)).xyz;
        mat3 m=mat3(transform);
        dermis=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
        gl_Position=projectionMatrix*viewMatrix*vec4(sampleWorld,1.);
      }`,
    fragmentShader: `
      #include <packing>
      ${varyings}
      ${sightGLSL}
      ${tissueGLSL}
      #ifdef RUNNER
      uniform float vigor;
      #endif
      void main(){
        vec3 w=sampleWorld;
        vec3 V=normalize(cameraPosition-w),N=normalize(dermis);
        float pulse=systole(w);
        vec3 pigment=vec3(.098,.027,.033);
        vec4 gloss=vec4(1.,.84,.82,72.);
        vec3 bio;
        #ifdef SHEET
          vec3 geometric=normalize(cross(dFdx(w),dFdy(w)));
          vec4 sheet=membrane(w,N,volume,pigment,N,gloss);
          if(sheet.a<.44)discard;
          N=normalize(N+geometric*.61);
          bio=sheet.rgb;
        #else
          if(volume<.08)discard;
          vec2 st=w.xz*.7+vec2(w.y*.6,w.y*1.32);
          vec3 stria=texture2D(tendons,st).rgb;
          float barb=step(3.5,organ.x);
          float pearl=1.-step(.2,abs(organ.x-3.));
          float shell=1.-step(.2,abs(organ.x-2.));
          float line=1.-step(.2,abs(organ.x-1.));
          float flank=pow(1.-abs(dot(N,V)),2.);
          float groove=pow(.5+.5*cos(97.*organ.z+stria.r*2.8),3.);
          pigment=mix(vec3(.125,.027,.048),vec3(.206,.078,.039),line);
          pigment=mix(pigment,vec3(.033,.021,.052)+flank*vec3(.041,.068,.092),shell);
          pigment=mix(pigment,vec3(.49,.26,.128),barb);
          pigment=mix(pigment,vec3(.4,.103,.007),pearl);
          pigment*=(.47+stria.r*1.55)*(.84+.24*organ.y+.16*groove);
          N=reliefNormal(w,N,stria.r-.053*groove,.004);
          gloss=vec4(vec3(.94,.84,.89)+pearl*.32,70.+shell*49.+pearl*42.);
          float seed=smoothstep(.12,.55,organ.z);
          bio=vec3(1.,.19,.022)*pearl*(.052+.51*seed)*(.34+pulse*.92)*(.25+.75*organ.y);
          bio+=vec3(.198,.027,.012)*line*(.12+pulse*.65)*organ.y;
          bio*=.23+.91*stria.r+.24*groove;
          #ifdef RUNNER
            float fed=vigor;
          #else
            float fed=sapAt(w);
          #endif
          pigment=mix(vec3(.061,.052,.067)*(.51+stria.r),pigment,fed);
          bio*=.04+.96*fed;
          bio+=mix(vec3(.017,.024,.037),vec3(.059,.044,.123),fed)*flank*(.48+stria.r);
          #ifdef RUNNER
            bio*=vec3(2.,3.36,1.61);
          #endif
        #endif
        vec3 lit=fixtureLight(w,N,V,pigment,gloss);
        vec3 direction;
        lit+=pigment*(.017+bounceAt(w,N,direction)*.64);
        vec3 color=inShadow(lit,w,0.,N,pigment,gloss);
        gl_FragColor=vec4(color+bio*smoothstep(.11,.68,volume),1.);
        #include <colorspace_fragment>
      }`,
  })
}
export function runner(q, light) {
  const g = new T.Group()
  const material = skin(light.uniforms, 'RUNNER')
  const growth = new T.Mesh(anatomy('runner'), material)
  growth.rotation.x = -Math.PI / 2
  growth.castShadow = true
  g.add(growth)
  g.position.set(q.x, 0, q.z)
  g.userData.update = (b, t, dt, fx, fault, matchTime) => {
    const dying = b.offline ? Math.max(0, matchTime - b.lostAt) : 0
    const vital = 1 - T.MathUtils.smoothstep(dying, 0, 12)
    const swell = 0.96 + 0.04 * vital * Math.sin(t * 2.48)
    const curl = 1 - T.MathUtils.smoothstep(dying, 34, 60)
    material.uniforms.vigor.value = vital
    growth.scale.set(0.25 + 0.75 * curl, 0.25 + 0.75 * curl, (0.79 + 0.21 * vital) * swell * b.h)
  }
  g.userData.release = () => {
    growth.geometry.dispose()
    material.dispose()
  }
  return g
}

// Stamp growth in stable world coordinates. Only the occupied neighbourhood
// is submitted. A continuous vertex displacement field joins adjacent tiles.
export function colonies(scene, map, uniforms, software) {
  const living = skin(uniforms, 'ROOTS')
  const nodes = {}
  const pitch = 2 * map.s
  function batch(key, geo, mat, count) {
    const m = new T.InstancedMesh(geo, mat, count)
    m.count = 0
    m.frustumCulled = false
    nodes[key] = m
    scene.add(m)
    return m
  }
  const sheet = batch(
    'bed',
    new T.PlaneGeometry(pitch, pitch, software ? 9 : 26, software ? 9 : 26),
    skin(uniforms, 'SHEET'),
    380,
  )
  const names = ['nest', 'knot', 'comb']
  for (const name of names)
    for (const suffix of ['', 'Far']) {
      const id = name + suffix
      batch(id, anatomy(id), living, 100)
    }
  const faces = []
  function attach(x, z, turn, width) {
    const n = Math.floor(width / 3.45)
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * width
      faces.push({ x: x + Math.cos(turn) * u, z: z - Math.sin(turn) * u, turn })
    }
  }
  const pollen = spores(scene, uniforms)
  let dropping = false
  let last = '',
    prevX,
    prevZ
  const pivot = new T.Object3D(),
    spot = { x: 0, z: 0 }
  function put(node) {
    if (node.count >= node.instanceMatrix.count) return
    pivot.updateMatrix()
    node.setMatrixAt(node.count++, pivot.matrix)
  }
  return {
    attach,
    update(cam, comm) {
      const { x, z } = cam.position
      const X = Math.floor(x / pitch),
        Z = Math.floor(z / pitch)
      pollen.visible = !comm && !!map.voltage
      if (comm || !map.voltage) {
        for (const m of Object.values(nodes)) m.visible = false
        for (const bulb of uniforms.sacs.value) bulb.w = 0
        last = ''
        return
      }
      if (
        last === map.signature &&
        prevX === X &&
        prevZ === Z &&
        !(dropping && uniforms.growthAge.value >= 0.78)
      )
        return
      dropping = false
      const retreat = uniforms.growthAge.value < 0.78 ? uniforms.powerMap.value.image.data : null
      last = map.signature
      prevX = X
      prevZ = Z
      for (const node of Object.values(nodes)) node.count = 0
      let seed
      function rand() {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return seed / 4294967296
      }
      const bulbs = []
      function add(px, py, pz, turn, d2) {
        const suffix = d2 < (software ? 25 : 119) ? '' : 'Far'
        const key = names[[0, 1, 1, 2, 1][Math.floor(rand() * 5)]] + suffix
        pivot.position.set(px, py, pz)
        if (py) pivot.rotation.set(0, turn, rand() * 6.28, 'YXZ')
        else pivot.rotation.set(-Math.PI / 2, 0, rand() * 6.28, 'XYZ')
        const lift = 0.41 + 1.04 * rand()
        pivot.scale.set(0.62 + 0.81 * rand(), 0.59 + 0.87 * rand(), lift)
        if (key.startsWith('nest') || key.startsWith('comb')) {
          const dx = py ? Math.sin(turn) : 0,
            dz = py ? Math.cos(turn) : 0
          spot.x = px + dx * 1.16
          spot.z = pz + dz * 1.16
          const gain = Math.min(1, Math.max(0, (-charge(map, spot) - 0.16 - py * 0.091) * 1.84))
          const feed = map.sap && charge(map, spot, map.sap) < 0.05 ? 0.51 * gain ** 2 : 1
          if (gain > 0)
            bulbs.push({
              x: px + dx * 0.39,
              y: py || 0.31,
              z: pz + dz * 0.39,
              d2,
              gain: feed * gain * (key.startsWith('nest') ? 1.51 : 0.85),
            })
        }
        put(nodes[key])
      }
      const range = software ? 5 : 9
      for (let i = X - range; i <= X + range; i++)
        for (let j = Z - range; j <= Z + range; j++) {
          const a = (i + 0.5) * pitch,
            b = (j + 0.5) * pitch,
            d2 = (a - x) ** 2 + (b - z) ** 2
          if (d2 > range * range * pitch * pitch) continue
          let mass = 0
          for (const u of [-1, 1])
            for (const v of [-1, 1]) {
              spot.x = a + (u * pitch) / 4
              spot.z = b + (v * pitch) / 4
              mass = Math.max(mass, -charge(map, spot))
              if (!mass && retreat && retreat[cell(map, spot) * 4 + 2] > 5) {
                mass = 0.01
                dropping = true
              }
            }
          if (!mass || groundAt(map, a, b) > 0.02) continue
          pivot.scale.setScalar(1)
          pivot.position.set(a, 0, b)
          pivot.rotation.set(-Math.PI / 2, 0, 0, 'XYZ')
          put(sheet)
          seed = (Math.imul(i + 421, 73856093) ^ Math.imul(j + 651, 19349663)) >>> 0
          if (rand() < 0.22) continue
          add(a + rand() * 1.54 - 0.77, 0, b + rand() * 1.54 - 0.77, 0, d2)
        }
      for (const [i, f] of faces.entries()) {
        const { x: a, z: b, turn } = f,
          d2 = (a - x) ** 2 + (b - z) ** 2
        if (d2 > 405) continue
        const dx = Math.sin(turn),
          dz = Math.cos(turn)
        spot.x = a + dx * 1.35
        spot.z = b + dz * 1.35
        if (charge(map, spot) >= -0.06) {
          if (!retreat || !(retreat[cell(map, spot) * 4 + 2] > 16)) continue
          dropping = true
        }
        seed = Math.imul(i + 133, 1632299) >>> 0
        add(a + dx * 0.19, 1 + rand() * 2.39, b + dz * 0.19, turn, d2)
      }
      bulbs.sort((a, b) => a.d2 - b.d2)
      uniforms.sacs.value.forEach((v, i) => {
        const src = bulbs[i]
        if (src) v.set(src.x, src.y, src.z, src.gain)
        else v.set(0, 0, 0, 0)
      })
      for (const node of Object.values(nodes)) {
        node.visible = !!node.count
        if (node.count) node.instanceMatrix.needsUpdate = true
      }
    },
  }
}

// Small clusters shed drifting motes. They rise and disperse in the same
// pulse as the gland, fading before reset. Depth cuts them off at bulkheads.
function spores(scene, uniforms) {
  const points = new T.BufferGeometry(),
    seeds = []
  for (let i = 0; i < 340; i++) seeds.push(i % 10, (i * 0.618033) % 1, (i * 0.15485863) % 1)
  points.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const m = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec4 sacs[10];
      uniform float echoTime;
      varying float intensity;
      void main(){
        vec4 origin=sacs[int(position.x)];
        float t=fract(position.y+echoTime*(.077+.096*position.z));
        float angle=position.z*62.8+.46*echoTime;
        vec3 drift=vec3(cos(angle),0.,sin(angle))*(.19+1.31*t);
        drift.xz+=.19*sin(3.*drift.zx+1.83*echoTime);
        drift.y=t*(1.1+1.7*position.z);
        vec4 pos=viewMatrix*vec4(origin.xyz+drift,1.);
        intensity=sin(3.14159*t)*origin.w*(.52+.43*sin(angle*4.))*(1.-smoothstep(7.,15.,-pos.z));
        gl_PointSize=clamp(18./max(.25,-pos.z),1.8,11.);
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader: `
      varying float intensity;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r=dot(d,d);
        gl_FragColor=vec4(vec3(.92,.34,.106),intensity*(exp(-r*61.)+.124*exp(-r*17.)));
      }`,
  })
  const cloud = new T.Points(points, m)
  cloud.frustumCulled = false
  scene.add(cloud)
  return cloud
}
