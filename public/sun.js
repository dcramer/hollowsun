import * as T from '/three/build/three.module.min.js'
import { Parts } from './models.js'

const radius = 2.96,
  height = 7.84
// Use the direction of the shell's surface, not the screen, to pin the veins
// to the crust when a player circles the objective.
const noise = `
  float hash21(vec2 p) {
    vec3 v = fract(p.xyx*vec3(.11369,.13787,.12883));
    v+=dot(v,v.yzx+19.19);
    return fract((v.x+v.y)*v.z);
  }
  float field(vec2 p){
    vec2 cell=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash21(cell),hash21(cell+vec2(1.,0.)),f.x),
               mix(hash21(cell+vec2(0.,1.)),hash21(cell+1.),f.x),f.y);
  }
  float turbulence(vec2 p){
    mat2 r=mat2(1.7,1.2,-1.2,1.7);
    return .51*field(p)+.27*field(r*p)+.14*field(r*r*p)+.08*field(r*r*r*p);
  }
`
function ironwork(light) {
  const casing = new Parts(),
    bearing = new Parts()
  for (const dir of [-1, 1]) {
    for (const [level, rad, h, tone] of [
      [2.57, 2.6, 0.32, 0x728499],
      [2.81, 3.54, 0.31, 0x334558],
      [3.08, 3.41, 0.32, 0x869eab],
    ]) {
      casing.tube(tone, 0, dir * level, 0, rad, rad, h, 48)
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        u = Math.sin(a),
        v = Math.cos(a)
      casing.box(0x465567, u * 3.281, dir * 2.68, v * 3.281, 0.59, 0.762, 1.335, 0, a)
      casing.box(
        i % 4 ? 0x7ad8ff : 0xffb34d,
        u * 3.962,
        dir * 2.63,
        v * 3.962,
        0.385,
        0.089,
        0.043,
        0,
        a,
        0,
        true,
      )
      if (i % 4 === 0) {
        casing.box(0x364458, u * 5.053, 3.71, v * 5.053, 0.681, 1.064, 6.52, 0, a)
        for (const k of [-1, 1])
          casing.box(
            0x68949f,
            u * 5.22 + k * v * 0.343,
            3.235,
            v * 5.22 - k * u * 0.343,
            0.058,
            0.056,
            6.49,
            0,
            a,
          )
      }
      const r = 3.186
      bearing.box(0x465065, u * r, dir * 1.996, v * r, 0.59, 0.482, 0.728, 0, a)
      bearing.box(0xd26628, u * (r + 0.38), dir * 1.996, v * (r + 0.38), 0.39, 0.237, 0.05, 0, a)
      if (i % 4 === 0) {
        bearing.box(0x1b293e, u * 3.224, dir * 0.88, v * 3.224, 0.562, 1.772, 0.665, 0, a)
        bearing.box(0xb9bec4, u * 3.387, dir * 0.937, v * 3.387, 0.634, 1.529, 0.555, 0, a)
        bearing.box(0x79d5ff, u * 3.672, dir * 0.895, v * 3.672, 0.176, 1.166, 0.053, 0, a, 0, true)
      }
    }
  }
  // Segmented magnetic return yoke, radial heat vanes and the injection
  // lens are the surfaces a player at deck height sees most often.
  for (const [r, y, h, c] of [
    [3.26, -3.237, 0.177, 0x1c2937],
    [2.81, -3.335, 0.131, 0x3d4d62],
    [1.931, -3.446, 0.202, 0x111d27],
    [1.41, -3.597, 0.246, 0x384456],
    [1.122, -3.751, 0.146, 0x0d1724],
    [0.809, -3.857, 0.174, 0x583124],
  ]) {
    casing.tube(c, 0, y, 0, r, r, h, 64)
  }
  for (let j = 0; j < 48; j++) {
    const a = (j * Math.PI) / 24,
      x = Math.sin(a),
      z = Math.cos(a)
    casing.box(j % 4 ? 0x526678 : 0xc25e26, x * 2.611, -3.418, z * 2.611, 0.212, 0.245, 1.318, 0, a + 0.171)
    casing.box(0x0e1b2a, x * 2.651, -3.55, z * 2.651, 0.096, 0.068, 0.741, 0, a + 0.171)
    casing.box(0x628091, x * 1.641, -3.558, z * 1.641, 0.083, 0.118, 0.474, 0, a - 0.31)
    if (j % 4 === 0) {
      casing.box(0xff792c, x * 1.261, -3.747, z * 1.261, 0.534, 0.036, 0.108, 0, a, 0, true)
      casing.box(0x82d1ec, x * 2.921, -3.573, z * 2.921, 0.134, 0.024, 0.21, 0, a + 0.171, 0, true)
    }
  }
  for (const r of [0.34, 0.606, 0.773, 2.09])
    casing.add(
      new T.TorusGeometry(r, 0.029, 6, 68),
      r < 1 ? 0xff792f : 0x819ca9,
      0,
      r < 1 ? -3.953 : -3.57,
      0,
      1,
      1,
      1,
      Math.PI / 2,
      0,
      0,
      r < 1,
    )
  // The spindle rotates inside a stationary bus. The returns loop down
  // from the underside of the magnets and rise into the ceiling trays.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4,
      x = Math.sin(a),
      z = Math.cos(a)
    const point = (r, y, v = 0) => new T.Vector3(x * r + v * z, y, z * r - v * x)
    const fit = (c, r, y, v, w, h, d, lit = false) => {
      const p = point(r, y, v)
      casing.box(c, p.x, p.y, p.z, w, h, d, 0, a, 0, lit)
    }
    fit(0x253245, 3.971, -2.71, 0, 1.102, 0.941, 1.017)
    fit(0x657986, 4.18, -2.507, 0, 0.97, 1.14, 0.747)
    fit(0xdb4f1e, 4.427, -2.448, 0, 0.818, 0.721, 0.413)
    fit(0x162230, 4.4, -2.372, 0, 0.736, 0.562, 0.517)
    for (let k = -1; k <= 1; k++) {
      fit(0x8ce0ff, 4.674, -2.379 + k * 0.132, 0, 0.548, 0.06, 0.043, true)
      const v = k * 0.339
      const bend = new T.CatmullRomCurve3([
        point(4.037, -2.95, v),
        point(4.45, -3.46, v),
        point(5.92, -3.27 + 0.227 * k, v * 1.37),
        point(7.34, -1.89 + 0.122 * k, v * 1.46),
        point(8.66, 1.48, v),
        point(8.82, 5.16, v),
      ])
      const hose = new T.TubeGeometry(bend, 28, k ? 0.107 : 0.179, 10, false)
      casing.add(hose, k < 0 ? 0x485262 : k === 0 ? 0x111c2a : 0x973612, 0, 0, 0, 1, 1, 1)
      hose.dispose()
      for (const t of [0.049, 0.183, 0.317, 0.45, 0.585, 0.72, 0.86]) {
        const p = bend.getPointAt(t),
          normal = bend.getTangentAt(t)
        const euler = new T.Euler().setFromQuaternion(
          new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), normal),
        )
        const rad = k ? 0.137 : 0.217
        casing.tube(0x8694a3, p.x, p.y, p.z, rad, rad, 0.156, 10, euler.y, false, euler.x, euler.z)
      }
    }
    fit(0x192636, 8.727, 2.041, 0, 1.557, 3.843, 1.423)
    fit(0x51606b, 8.268, 2.021, 0, 1.382, 3.658, 0.877)
    for (let j = 0; j < 10; j++)
      fit(j === 1 ? 0x88daff : 0x152231, 7.782, 0.662 + j * 0.295, 0, 1.171, 0.106, 0.214, j === 1)
  }
  const g = light.dress(casing.group())
  const spin = light.dress(bearing.group())
  spin.name = 'rotor'
  g.add(spin)
  return g
}
function crust(uniforms) {
  return new T.Mesh(
    new T.SphereGeometry(radius, 112, 72),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
      varying vec3 axis,eye;
      void main(){
        vec4 q=modelMatrix*vec4(position,1.);
        axis=normal;
        eye=cameraPosition-q.xyz;
        gl_Position=projectionMatrix*viewMatrix*q;
      }`,
      fragmentShader: `
      uniform sampler2D rock;
      uniform float time,solar,phase;
      varying vec3 axis,eye;
      ${noise}
      void main(){
        vec3 n=normalize(axis);
        vec2 uv=vec2(n.x-n.z*.68,n.y+n.z*.39);
        float mineral=texture2D(rock,uv*1.06).r;
        float ash=turbulence(uv*8.8);
        float facing=max(0.,dot(n,normalize(eye)));
        float rim=1.-facing;
        float f=field(uv*82.+ash*4.);
        float crust=pow(max(0.,ash-.19),3.)*(.15+mineral*5.);
        vec3 stone=vec3(.058,.064,.078)*crust*clamp(.42+n.y,0.,1.);
        // Each extraction front prises another fault open across the sphere.
        float d=abs(n.y-.37*n.x+.24*n.z+.075+.49*(ash-.5)+.021*f);
        float branch=abs(n.z+.34*n.y-.42+.38*ash-.018*f);
        float f1=smoothstep(.0,1.,phase),f2=smoothstep(1.,2.,phase);
        float cut=max(f1*exp(-d*98.),f2*exp(-branch*119.));
        float edge=pow(rim,6.)*(.36+ash*1.51+1.56*f);
        vec3 heat=vec3(1.42,.104,.014)*(edge+cut*(.39+1.36*f))*solar;
        heat+=vec3(1.1,.58,.24)*(pow(rim,19.)+.52*pow(cut,3.));
        heat+=vec3(.285,.018,.004)*pow(rim,2.85)*ash*(.38+mineral);
        gl_FragColor=vec4(heat+stone,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
}
// Evaluate the distance between each eye ray and the limb of the star.
// The near side of a strut masks the hot plasma behind it.
function corona(uniforms) {
  const m = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.BackSide,
    vertexShader: `
      varying vec3 ray, center;
      void main(){
        vec4 q=modelMatrix*vec4(position,1.);
        center=modelMatrix[3].xyz-cameraPosition;
        ray=q.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*q;
      }`,
    fragmentShader: `
      uniform float time,solar;
      varying vec3 ray,center;
      ${noise}
      void main(){
        vec3 unit=normalize(ray);
        float proj=dot(center,unit);
        vec3 offset=proj*unit-center;
        float dist=length(offset);
        float r=dist-2.96;
        if(proj<=.0||r<-.01||r>3.15)discard;
        vec3 n=offset/dist;
        vec2 p=vec2(n.x+n.z*.68,n.y+n.z*.33);
        float wind=turbulence(p*8.+vec2(-time*.3,time*.19));
        float filament=turbulence(p*(25.+r*5.)+wind*5.-r*3.+time*.27);
        float trail=field(p*94.+filament*4.+time*.64);
        float crest=wind*.73+.27*filament;
        float plasma=exp(-max(r,0.)*(12.-8.*crest))*pow(.4+filament,3.);
        float wisp=1.-smoothstep(.0,.046,abs(filament-.45-r*.36));
        vec3 c=vec3(.92,.045,.003)*(plasma*(.4+.79*trail)+wisp*.28*exp(-r*3.9));
        c+=vec3(.092,.004,.0007)*exp(-r*1.18)*(1.-smoothstep(1.8,3.14,r));
        c+=vec3(1.,.37,.064)*exp(-r*34.)*(.45+.96*trail);
        gl_FragColor=vec4(c*solar,1.);
        #include <colorspace_fragment>
      }`,
  })
  return new T.Mesh(new T.SphereGeometry(6.2, 56, 42), m)
}
function sparks(uniforms) {
  const geometry = new T.BufferGeometry()
  const seeds = []
  let seed = 713
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 1420; i++) seeds.push(roll(), roll(), roll())
  geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 10)
  return new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      uniform float time,solar;
      varying float fade;
      void main(){
        float a=position.x*6.283;
        float t=fract(time*(.24+position.y*.27)+position.z);
        float h=position.y*1.12-.98;
        float r=sqrt(1.-h*h)*2.94+t*(.35+position.z);
        vec3 p=vec3(cos(a)*r,h*2.96,sin(a)*r);
        p.y+=t*.74-10.*t*t;
        p.xz+=t*vec2(sin(time*1.74+a),sin(time*1.1+h*7.))*.51;
        vec4 at=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*at;
        gl_PointSize=clamp((14.+position.z*30.)/max(.2,-at.z),1.,8.);
        fade=solar*step(-7.81,p.y)*(.081+.65*position.z)*(1.-t)*(.78+.22*sin(a*41.+time*7.));
      }`,
      fragmentShader: `
      varying float fade;
      void main(){
        vec2 p=(gl_PointCoord-.5)*vec2(1.63,1.);
        gl_FragColor=vec4(1.,.14,.009,fade*exp(-dot(p,p)*10.));
        #include <colorspace_fragment>
      }`,
    }),
  )
}
export function eclipse(parent, light, tex) {
  const root = new T.Group()
  root.position.y = height
  const uniforms = {
    time: light.time,
    solar: light.uniforms.solar,
    phase: { value: 0 },
    rock: { value: tex.wall },
  }
  root.add(crust(uniforms), corona(uniforms), ironwork(light), sparks(uniforms))
  const rotor = root.getObjectByName('rotor')
  const returns = [-1, 1].map((s) => new T.Vector3(s * 4.31, height - 2.38, -1.785))
  parent.add(root)
  let previous,
    rupture = -10
  return (time, state) => {
    const phase = state.phase || 0
    if (previous !== undefined && phase > previous) rupture = time
    previous = phase
    rotor.rotation.y = time * 0.163
    const age = time - rupture
    uniforms.phase.value = phase - (age < 1 ? 1 - T.MathUtils.smoothstep(age, 0, 1) : 0)
    const heat = (uniforms.solar.value =
      0.81 + 0.085 * Math.sin(time * 2.46) + phase * 0.11 + 1.7 * Math.exp(-age * 2.2))
    light.glint(root.position, 0xff3816, 17, 96 * heat)
    for (const p of returns) light.glint(p, 0x6acaff, 11.8, 12 * heat)
  }
}
