import * as T from '/three/build/three.module.min.js'
import { strike, combatPose } from './motion.js'
import data from './art/limbs.js'
import { finishGLSL, shellGLSL } from './finish.js'
import { textureAsset } from './assets.js'
import { chitin } from './sculpt.js'
import { brood, clamp } from './world.js'

const skins = ['talons', 'mandibles', 'bile', 'moths', 'ivory'].map((name) => {
  const atlas = textureAsset(name)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
})
const cache = []
const ease = (v, a, b) => T.MathUtils.smoothstep(v, a, b)

function geometry(k) {
  const [n, encoded] = data[k]
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
    xyz = new Int16Array(bytes.buffer, 0, n * 5)
  const mesh = new T.BufferGeometry()
  const pos = [],
    uv = [],
    color = [],
    joints = [],
    weights = [],
    rgb = new T.Color()
  for (let j = 0; j < n; j++) {
    const x = xyz[j * 5] / 26000,
      y = xyz[j * 5 + 1] / 26000,
      z = xyz[j * 5 + 2] / 26000
    pos.push(x - 0.5, y - 0.5, z)
    uv.push(x * 0.5, y)
    const i = j * 10
    color.push(
      ...rgb.setRGB(bytes[i + 6] / 255, bytes[i + 7] / 255, bytes[i + 8] / 255, T.SRGBColorSpace).toArray(),
    )
    const elbow = ease(y + x * 0.49, 0.29, 0.85)
    let tip = ease(x, 0.48, 0.78)
    if (k === 1) tip *= 1 - ease(y, 0.27, 0.48)
    if (k === 3) tip = ease(y - x * 0.47, 0.05, 0.61)
    if (k === 4) tip = 0
    weights.push((1 - elbow) * (1 - tip), elbow * (1 - tip), tip, 0)
    joints.push(0, 1, 2, 0)
  }
  for (const [name, values, size] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['pigment', color, 3],
    ['skinWeight', weights, 4],
  ])
    mesh.setAttribute(name, new T.Float32BufferAttribute(values, size))
  mesh.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
  mesh.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer, n * 10), 1))
  mesh.computeVertexNormals()
  return mesh
}
function shell(lighting) {
  return new T.ShaderMaterial({
    uniforms: {
      ...lighting,
      organ: { value: skins[0] },
      cuticle: { value: chitin },
      glimpse: { value: 0 },
      membrane: { value: 0 },
      morph: { value: 0 },
      breath: { value: 0 },
    },
    side: T.DoubleSide,
    vertexShader: `
    attribute vec3 pigment;
    #include <common>
    #include <skinning_pars_vertex>
    varying vec3 N,V,hue;
    varying vec2 paint;
    void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 point=modelViewMatrix*vec4(transformed,1.);
      hue=pigment;paint=uv;N=normalMatrix*objectNormal;V=-point.xyz;
      gl_Position=projectionMatrix*point;
    }`,
    fragmentShader: `
    ${finishGLSL}
    ${shellGLSL}
    uniform sampler2D organ,cuticle;
    uniform float glimpse,dampness,membrane,breath,morph;
    uniform vec3 directions[6],lamps[6],bounce;
    varying vec3 N,V,hue;
    varying vec2 paint;
    void main(){
      vec4 ink=texture2D(organ,paint);
      vec3 base=mix(hue,ink.rgb,smoothstep(.4,.98,ink.a));
      vec3 n=normalize(N),eye=normalize(V);
      if(!gl_FrontFacing)n=-n;
      // The tiny ridges follow the skin through the bend, even at full reach.
      vec2 uv=paint*vec2(2.,1.);
      float scale=texture2D(cuticle,uv*2.17).r;
      float pores=texture2D(cuticle,uv.yx*7.32+scale*.056).g;
      float h=dot(base,vec3(.47,.42,.11));
      float tip,plate;
      vec3 reflection;
      base=cuticleColor(base,scale,dot(n,eye),tip,plate,reflection);
      // Match the living side of the first-person limb to the adult
      // carapace. All five still take their lighting from nearby fixtures.
      float value=dot(base,vec3(.25,.61,.14));
      vec3 pigment=morph<.5 ? vec3(.89,.72,.96) :
                   morph<1.5 ? mix(vec3(1.68,.34,.36),vec3(1.46,1.22,.95),smoothstep(.22,.51,h)) :
                   morph<2.5 ? mix(vec3(1.36,.98,.45),vec3(1.19,1.63,.14),scale) :
                   morph<3.5 ? mix(vec3(.63,.54,1.74),vec3(.21,1.63,1.79),scale) :
                   mix(vec3(.68,.61,.74),vec3(1.61,.413,.129),smoothstep(.44,.76,pores)*.81);
      base=mix(base,value*pigment,.65);
      float tissue=membrane*(1.-tip)*smoothstep(.1,.41,uv.x);
      float film=clamp(dampness*.73+tissue*.44,0.,1.);
      float ridge=.00057*h+(.00032*scale+.00013*pores)*(1.-.62*tip);
      base*=.82+.31*scale+.096*pores;
      base.r*=1.+tissue*breath*.21;
      n=reliefNormal(-V,n,ridge,1.);
      float edge=pow(max(0.,1.-abs(dot(eye,n))),3.);
      vec4 lobe=surfaceLobe(.79-.095*scale-.15*plate-.14*film,.012,reflection);
      vec3 light=base*(bounce+vec3(.022,.047,.054)+glimpse*vec3(.13,.4,.46));
      for(int i=0;i<6;i++){
        vec3 dir=directions[i];
        float through=max(0.,-dot(n,dir))*tissue*(.22+.78*edge);
        light+=lamps[i]*(response(n,dir,eye,base,lobe)+through*vec3(.096,.016,.005));
      }
      gl_FragColor=vec4(light/(1.+light*.58),1.);
    }`,
  })
}
function pair(k, material) {
  return [1, -1].map((direction) => {
    const model = new T.SkinnedMesh((cache[k] ??= geometry(k)), material)
    const bones = [new T.Bone(), new T.Bone(), new T.Bone()]
    model.add(bones[0])
    bones[0].add(bones[1])
    bones[1].add(bones[2])
    bones[1].position.set(-0.23, -0.13, 0)
    bones[2].position.set(0.24, k === 1 ? -0.17 : 0.37, 0)
    model.bind(new T.Skeleton(bones))
    model.frustumCulled = false
    return { model, bones, direction }
  })
}
export class Appendages {
  constructor(lighting) {
    this.scene = new T.Scene()
    this.material = shell(lighting)
    this.pool = []
    this.side = 0
    this.age = this.castAge = 1
    this.run = this.phase = this.sway = 0
  }
  attack(swing, k) {
    this.attackKind = k
    this.side = swing ? +(swing > 0) : 1 - this.side
    this.age = swing ? Math.max(0, brood[k].delay - Math.abs(swing)) : 0
  }
  update(cam, p, dt, now, motion, seconds, gait) {
    const k = p.k
    if (k !== this.k) {
      this.scene.clear()
      this.k = k
      this.arms = this.pool[k] ??= pair(k, this.material)
      for (const a of this.arms) this.scene.add(a.model)
      this.material.uniforms.morph.value = k
      this.material.uniforms.organ.value = skins[k]
      this.material.uniforms.membrane.value = [0.26, 0.34, 1, 0.85, 0.06][k]
      this.angle = p.yaw
      if (this.attackKind !== k) this.age = 1
    }
    const wave = seconds % 3.85
    this.material.uniforms.glimpse.value = p.vision ? 1 - ease(wave, 0.03, 2.66) : 0
    this.material.uniforms.breath.value = Math.sin(now * (p.hp < p.max * 0.5 ? 6.45 : 3.09))
    const hitPhase = clamp(this.age / brood[k].delay, 0, 1)
    const attack = strike(k, hitPhase)
    const gesture = combatPose(this, k, hitPhase)
    const power = Math.sin(Math.PI * clamp(this.castAge / 0.54, 0, 1))
    this.age += dt
    this.castAge += dt
    const load = Math.sin(Math.PI * clamp((p.reload || 0) / (brood[k].reload || 1), 0, 1))
    const y = p.yaw - this.angle
    this.angle = p.yaw
    this.sway = T.MathUtils.damp(this.sway, clamp(Math.sin(y) / Math.max(0.001, dt), -3, 3), 12, dt)
    if (this.velocityY < -2 && p.ground) this.landing = Math.min(1, -this.velocityY / 8)
    this.velocityY = p.vy || 0
    this.landing = T.MathUtils.damp(this.landing || 0, 0, 10, dt)
    this.climb = T.MathUtils.damp(this.climb || 0, p.cling ? 1 : 0, 18, dt)
    this.leap = T.MathUtils.damp(this.leap || 0, p.dash ? 1 : 0, 14, dt)
    this.phase = gait.phase
    this.run = T.MathUtils.damp(this.run, Math.min(1, p.walk / 7), 12, dt)
    const height = 2 * Math.tan((cam.fov * Math.PI) / 360) * 0.64
    const width = height * cam.aspect
    const size = Math.min(height * [0.595, 0.531, 0.494, 0.579, 0.547][k], width * 0.384)
    for (const [i, { model, bones, direction: d }] of this.arms.entries()) {
      const breath = Math.sin(now * (p.hp < p.max * 0.5 ? 6.45 : 3.09) + i) * motion
      const beat = k === 3 ? gait.keys.wingl[2] * (p.flight ? 0.36 : 0.11) : 0
      const climb = this.climb * motion
      const stride = motion * d * this.run * clamp(gait.keys.body[0] * [54, 23, 15, 34, 10][k], -1, 1)
      const reach = climb * d * Math.sin(this.phase * 1.3)
      const settle = motion * this.landing
      // The rig names its positive X limbs "l". The first view limb is
      // placed at negative X, so the mirrored strike belongs to it.
      const lr = i ? 'l' : 'r'
      const sweeping = k === 0 && (this.side ? lr === 'r' : lr === 'l')
      const release = sweeping ? Math.sin(Math.PI * hitPhase) * Math.sin(2 * Math.PI * hitPhase) : 0
      const bite = k !== 0 || sweeping ? attack : 0
      const arc = [0.41, 0.47, 0.11, 0.14, 0.115][k] * bite
      const distance = k === 2 ? 0.049 * bite : -0.086 * bite
      const rise = [0.18, 0.09, 0.138, 0.06, 0.28][k] * bite
      const dip = [0.13, 0.04, 0.07, 0.25, 0.31][k] * power
      model.scale.set(d * size, size, size * 0.69)
      model.position.set(
        (gesture?.body[0] || 0) * 0.46 -
          d * (width * 0.5 - size * (0.36 + arc - 0.085 * power)) +
          this.sway * 0.009 * motion,
        height *
          (-0.321 +
            0.013 * stride +
            0.009 * breath +
            0.081 * reach -
            0.063 * settle +
            0.054 * this.leap -
            0.079 * release) +
          size * (rise - dip - 0.33 * load) +
          (gesture?.body[1] || 0) * 0.35,
        -0.64 +
          distance +
          (gesture?.body[2] || 0) * 0.5 +
          0.018 * stride +
          0.019 * breath -
          0.063 * this.leap -
          0.044 * reach +
          0.038 * release,
      )
      model.rotation.set(
        -0.12 + 0.047 * breath + 0.46 * power + 0.09 * stride + 0.29 * reach + 0.39 * release - 0.23 * settle,
        d * (0.083 + arc * 0.45 + beat),
        d * (-0.019 + 0.064 * stride - 0.132 * power - 0.73 * arc),
      )
      bones[1].rotation.x = 0.039 * breath + 0.38 * bite - 0.16 * load
      bones[1].rotation.z = 0.027 * breath + (k === 0 ? 0.22 : 0.07) * bite
      bones[2].rotation.z = (k === 1 ? 0.42 : -0.23) * bite + 0.026 * breath
      bones[2].rotation.y = beat * 1.43 + 0.27 * power
      const joint = gesture?.[['claw' + lr + '0', 'jaw', 'tail2', 'hook' + lr, 'head'][k]]
      if (joint) {
        bones[1].rotation.x += joint[0] * 0.4
        bones[2].rotation.z += d * joint[0] * 0.34
        bones[2].rotation.y += joint[1] * 0.45
      }
    }
  }
  dispose() {
    for (const set of this.pool)
      if (set)
        for (const { model } of set) {
          model.skeleton.dispose()
          model.geometry.dispose()
        }
    this.material.dispose()
  }
}
