import { gauntlets, carry } from './vanguard.js'
import { ink } from './fabrication.js'
import { enamel } from './enamel.js'
import { primary, steel } from './armory.js'
import { equipmentGLSL } from './finish.js'
import { kits } from './world.js'
import { actorSight } from './vision.js'
import * as T from '/three/build/three.module.min.js'
import models from './art/meshes.js'

const livery = [
  0x131923, 0x273342, 0x586572, 0xcfcfbd, 0x939596, 0x324451, 0xb4e6fa, 0xc24b24, 0x56261e, 0xf46a2b,
  0xc0c5bf, 0x222d3a, 0xc84717, 0xffb854,
].map((c) => new T.Color(c))
const metal = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.19,
  roughness: 0.81,
  side: T.DoubleSide,
})
metal.onBeforeCompile = (s) => {
  s.uniforms.steel = { value: enamel }
  s.vertexShader =
    'attribute float patina,finish; varying float wear,pigment; varying vec3 form,localN;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
   wear=patina;pigment=finish;form=position;localN=abs(normal);
   #include <begin_vertex>
 `,
    )
  s.fragmentShader =
    'uniform sampler2D steel; varying float wear,pigment; varying vec3 form,localN;\n' +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
  #include <color_fragment>
  vec3 axis=pow(localN,vec3(5.));axis/=max(.0001,axis.x+axis.y+axis.z);
  vec3 st=vec3(form.x,form.y-1.36,form.z)*3.9+.5;
  vec3 etch=texture2D(steel,st.xy).rgb*axis.z+texture2D(steel,st.zy).rgb*axis.x+texture2D(steel,st.xz).rgb*axis.y;
  float h=dot(etch,vec3(.6,.3,.1));
  bool cloth=abs(pigment-7.)<.1||abs(pigment-5.)<.1;
  bool gilt=abs(pigment-4.)<.1||abs(pigment-9.)<.1;
  bool shell=abs(pigment-11.)<.1;
  bool eye=pigment>11.5;
  vec3 reflection=eye?vec3(1.32,.94,.46):shell?vec3(.42,1.36,1.64):
      gilt?vec3(1.21,.87,.46):pigment>9.5?vec3(1.):vec3(.65,.92,1.46);
  float worn=smoothstep(.626,.79,etch.r+.21*wear);
  float grime=.37+.52*etch.b+.28*etch.g;
  vec3 undercoat=mix(vec3(.06,.073,.09),vec3(.137,.159,.172),etch.g);
  diffuseColor.rgb=pigmentColor(mix(diffuseColor.rgb,undercoat,worn)*grime);
 `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
  #include <roughnessmap_fragment>
  roughnessFactor=cloth?.94:eye?.38:mix(.73,gilt?.55:.49,smoothstep(.13,.57,h));
 `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
  #include <metalnessmap_fragment>
  metalnessFactor=cloth||pigment>9.5?0.:gilt?.36:.45;
 `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
  #include <normal_fragment_maps>
  normal=reliefNormal(-vViewPosition,normal,h,cloth?.00065:.0018);
 `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
  diffuseColor.rgb*=mix(1.,.14,smoothstep(.03,.89,wear));
  outgoingLight*=mix(1.,.14,smoothstep(.03,.89,wear));
  if(eye)diffuseColor.rgb*=1.36;
  #include <opaque_fragment>
 `,
      )
  actorSight(s, true, 'reflection')
}

const pieces = new Map()
function cast(name) {
  if (!pieces.has(name)) {
    const [count, encoded] = models[name]
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
    const pos = new Int16Array(bytes.buffer, 0, count * 4)
    const geom = new T.BufferGeometry(),
      coords = [],
      colors = [],
      wear = [],
      surface = []
    for (let j = 0; j < count; j++) {
      const i = j * 4,
        mat = bytes[8 * j + 6]
      coords.push(pos[i] * 0.0001, pos[i + 1] * 0.0001, pos[i + 2] * 0.0001)
      colors.push(...livery[mat].toArray())
      wear.push(bytes[8 * j + 7] / 127)
      surface.push(mat)
    }
    geom.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geom.setAttribute('patina', new T.Float32BufferAttribute(wear, 1))
    geom.setAttribute('finish', new T.Float32BufferAttribute(surface, 1))
    geom.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer, count * 8), 1))
    geom.computeVertexNormals()
    pieces.set(name, geom)
  }
  return new T.Mesh(pieces.get(name), metal)
}

export function anatomy(k, parts) {
  for (const name of ['body', 'head', 'palpl', 'palpr']) {
    if (!models[k + name]) continue
    const ornament = cast(k + name),
      joint = parts[name]
    ornament.position.copy(joint.userData.rest).negate()
    joint.add(ornament)
  }
}

// Use the same castings and UVs as the first-person equipment. The field
// material receives shadows from the room and the other players' lanterns.
const steelParts = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.42, roughness: 0.8 })
steelParts.onBeforeCompile = (s) => {
  s.uniforms.steel = { value: steel }
  s.uniforms.transfers = { value: ink }
  const fields = ' varying vec3 rest,axis; varying float kind;\n'
  s.vertexShader =
    'attribute float coating;' +
    fields +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
    kind=coating; rest=position*.0037; axis=abs(normal);
   #include <begin_vertex>
 `,
    )
  s.fragmentShader =
    fields +
    s.fragmentShader
      .replace('#include <packing>', '#include <packing>\n' + equipmentGLSL)
      .replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   float ridge,rough;
   vec3 reflection;
   diffuseColor.rgb=equipment(diffuseColor.rgb,axis,rest,kind,ridge,rough,reflection);
 `,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
  s.fragmentShader = s.fragmentShader.replace(
    '#include <normal_fragment_maps>',
    `
   #include <normal_fragment_maps>
   normal=reliefNormal(-vViewPosition,normal,ridge,1.);
  `,
  )
  actorSight(s, true, 'reflection')
  s.fragmentShader = s.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
    if(kind>6.5&&kind<8.5){
      for(int i=0;i<5;i++){
        if(i>=lightCount)break;
        if(distance(carried[i],shadePosition)>.172) continue;
        float axial=max(0.,dot(normalize(cameraPosition-shadePosition),heading[i]));
        outgoingLight+=kind>7.5?vec3(.016,.17,.22):vec3(1.,.946,.803)*(.71+14.*pow(axial,7.));
        break;
      }
    }
    #include <opaque_fragment>
  `,
  )
}
const weapons = []
export function fieldKit(k) {
  if (!weapons[k]) {
    const w = primary(steelParts, k)
    const assembly = new T.Group()
    Object.assign(assembly.userData, { grip: w.grip, ammo: w.ammo })
    assembly.scale.setScalar(0.00108)
    w.tab.position.set(-w.mass - 6, 0, -96)
    assembly.add(w.case, w.slide, w.mag, w.tab)
    for (const m of assembly.children) m.geometry.setAttribute('color', m.geometry.getAttribute('tint'))
    weapons[k] = assembly
  }
  return weapons[k].clone()
}

export function equip(actor, q, dt) {
  const soldier = actor.userData.fittings
  const loadout = [q.k, q.u, q.gear].join('/')
  if (!actor.userData.seal) {
    const head = actor.userData.parts.head
    const seal = (actor.userData.seal = cast('pressureSeal'))
    seal.position.copy(head.userData.rest).negate()
    seal.castShadow = seal.receiveShadow = true
    head.add(seal)
  }
  if (actor.userData.loadout !== loadout) {
    soldier.clear()
    const gun = fieldKit(q.k)
    gun.name = 'primary'
    gun.position.set(0, 0, 0)
    const hands = new T.Group()
    hands.scale.setScalar(0.91)
    hands.add(gun)
    soldier.add(hands, cast('module' + (q.u ?? 0)))
    if (q.gear) {
      const extra = cast(q.gear)
      if (q.gear === 'lance') {
        extra.position.set(-0.082, -1.335, 0.412)
        hands.add(extra)
      } else soldier.add(extra)
    }
    actor.userData.gloves = gauntlets(soldier, steelParts)
    soldier.traverse((obj) => {
      if (obj.isMesh) obj.castShadow = obj.receiveShadow = true
    })
    actor.userData.lamp = gun.getObjectByName('inspection light')
    actor.userData.loadout = loadout
  }
  actor.userData.lamp.visible = !!q.vision
  const recoil = (actor.userData.recoil = Math.max(0, (actor.userData.recoil || 0) - dt * 6))
  const hands = soldier.children[0]
  const gun = hands.children[0]
  gun.position.z = 0.046 * recoil
  gun.children[1].position.z = 54 * recoil ** 2
  if (recoil > 0) actor.userData.ready = 0.55
  actor.userData.ready = Math.max(0, (actor.userData.ready || 0) - dt)
  const aim = (actor.userData.aim = T.MathUtils.damp(
    actor.userData.aim ?? (q.vision ? 1 : 0),
    actor.userData.ready > 0 || q.aiming || q.vision ? 1 : 0,
    actor.userData.ready > 0 || q.vision ? 32 : 8,
    dt,
  ))
  const cycle = q.reload
    ? Math.min(1, q.reload / (kits[q.k].reload * (q.gear === 'capacitor' ? 0.65 : 1)))
    : 0
  const reload = (actor.userData.reloadPose = T.MathUtils.damp(
    actor.userData.reloadPose || 0,
    Math.sin(cycle * Math.PI),
    18,
    dt,
  ))
  const stance = actor.userData.gait || 0
  const ready = Math.max(aim, stance * 0.71, (actor.userData.duck || 0) * 0.54)
  const t = 1 - cycle
  const remove = T.MathUtils.smoothstep(t, 0.15, 0.33) * (1 - T.MathUtils.smoothstep(t, 0.44, 0.66))
  gun.children[2].position.set(-56 * remove, -248 * remove, 69 * remove)
  gun.children[2].rotation.z = -0.32 * remove
  gun.children[3].rotation.set(0.13 * Math.sin(actor.userData.phase || 0) + 0.37 * recoil, 0, 0.48 * reload)
  const stride = stance * Math.sin(actor.userData.phase || 0)
  hands.position.set(
    0.024 + 0.075 * ready - 0.018 * stride,
    1.23 + 0.162 * aim - 0.067 * reload - 0.009 * stride * stride,
    -0.259 - 0.045 * ready - 0.028 * reload,
  )
  hands.rotation.set(
    -0.425 * (1 - ready) +
      0.195 * stance * (1 - aim) +
      aim * 0.035 +
      reload * 0.238 +
      0.77 * aim * T.MathUtils.clamp(q.pitch, -1.39, 1.39) +
      recoil * 0.13 +
      0.528 * (actor.userData.duck || 0) * (1 - stance),
    1.321 * (1 - ready) - reload * 0.248 + 0.044 * stride,
    -0.66 * reload - 0.05 * stride,
    'YXZ',
  )
  const reach = T.MathUtils.smoothstep(t, 0, 0.15) * (1 - T.MathUtils.smoothstep(t, 0.65, 0.81))
  carry(actor.userData, hands, gun, remove, reach)
}
