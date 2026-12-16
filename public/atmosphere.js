import * as T from '/three/build/three.module.min.js'
import { outlets, releaseAge } from './pressure.js'
import { flashGLSL } from './vision.js'

// Only allocate the small set of steam volumes that can be seen nearby.
// Neither their activation nor their trajectories depend on the camera.
export function exhaust(light, map) {
  const ports = outlets(map)
  const positions = Array.from({ length: 4 }, () => new T.Vector4())
  const flows = positions.map(() => new T.Vector4())
  light.uniforms.jets = { value: positions }
  light.uniforms.flows = { value: flows }
  return (eye) => {
    const time = light.uniforms.echoTime.value
    let n = 0
    for (const port of ports) {
      const age = releaseAge(port, time) - 0.167
      if (age < 0 || age >= 3.8) continue
      const range = Math.hypot(eye.x - port.x, eye.z - port.z)
      if (range > 25) continue
      positions[n].set(port.x, port.y, port.z, age)
      const cold = port.cold
      flows[n].set(port.dx, cold ? -1 : 0, port.dz, 1 - T.MathUtils.smoothstep(range, 17, 25))
      if (++n === positions.length) break
    }
    for (; n < positions.length; n++) positions[n].w = -1
  }
}

// Sample along the part of the camera ray inside each release. Sampling
// the whole hallway at fixed spacing would miss the narrow stream by the
// grille. Truncate the interval at the opaque depth, including moving bodies.
export const vaporGLSL = `
  uniform vec4 jets[4],flows[4];
  float suspended(vec3 p){
    vec3 n=textureLod(dustMap,p*.47,0.).rgb;
    return textureLod(dustMap,p+vec3(n.x-.5)*.025,0.).r*.58+
           textureLod(dustMap,p.yzx*2.17,0.).r*.29+
           textureLod(dustMap,p.zxy*4.71,0.).r*.13;
  }
  vec3 plume(vec3 ray,float depthM,float jitter){
    vec3 light=vec3(0.);
    for(int i=0;i<4;i++){
      vec4 jet=jets[i],flow=flows[i];
      float age=jet.w;
      if(age<0.)break;
      bool cold=flow.y<0.;
      vec3 axis=cold?normalize(vec3(flow.x*.31,-1.,0.)):normalize(vec3(flow.x,-.218,flow.z));
      vec3 centre=jet.xyz+axis*1.94;
      vec3 dir=centre-origin;
      float along=dot(dir,ray);
      float chord=6.25-dot(dir,dir)+along*along;
      if(chord<=0.)continue;
      float halfLen=sqrt(chord);
      float low=max(0.,along-halfLen),high=min(depthM,along+halfLen);
      if(high<=low)continue;
      float delta=(high-low)/22.;
      vec2 grid=jet.xz/sizeXZ+.5;
      vec2 energy=textureLod(powerMap,grid,0.).rg;
      float lit=1.-clamp(textureLod(dimmer,grid,0.).r+energy.g-(energy.r-.502)*2.24,0.,1.);
      float amount=0.,shine=0.;
      for(int j=0;j<22;j++){
        float t=low+delta*(float(j)+jitter);
        vec3 at=origin+ray*t;
        vec3 offset=at-jet.xyz;
        float s=dot(offset,axis);
        if(s<.0||s>4.21)continue;
        float arrival=age-s*(.109+.063*s);
        if(arrival<0.)continue;
        float r=.223+.239*s+.24*arrival;
        vec3 d=offset-axis*s;
        float spin=s*2.3-age*3.51;
        d.xz+=flow.zx*vec2(1.,-1.)*.105*s*sin(spin);
        if(!cold)d.y+=s*(.079*s-.13*cos(spin))-.055;
        else d.z+=.106*s*cos(spin);
        float radius=length(d)/r;
        if(radius>1.43)continue;
        vec3 field=(at-axis*(age*2.57)-vec3(.12,.34,-.19)*age)*.067;
        float curl=suspended(field+vec3(d.zyx*.047));
        float puff=smoothstep(.0,.075,arrival)*(1.-smoothstep(.51,1.94,arrival));
        float boundary=1.-smoothstep(.17,1.13,radius+.92*(.49-curl));
        float gather=boundary*puff*delta*(1.-smoothstep(1.77,4.11,s))*smoothstep(.13,.52,t);
        float density=gather*(.075+2.17*smoothstep(.345,.737,curl));
        amount+=density;
        if(sightMode==1){
          float mask=beamPower(at-lampOrigin,lampAxis);
          if(mask>0.)shine+=density*mask*visible(at,handView,handDepth);
        }
        for(int k=0;k<5;k++){
          if(k>=lightCount)break;
          vec3 diff=at-carried[k];
          float mask=beamPower(diff,heading[k]);
          if(mask>.001&&!wall(carried[k],diff)) shine+=density*mask;
        }
      }
      vec3 color=cold?vec3(.065,.161,.216):vec3(.116,.154,.164);
      light+=flow.w*(color*lit*(1.-exp(-1.51*amount))+vec3(.283,.392,.46)*(1.-exp(-2.3*shine)));
    }
    return light;
  }
`

// Recycle a world-space tile around the viewer. Particles are only visible
// when a beam or a nearby fitting actually illuminates their position.
export function motes(light, software, rand) {
  const geometry = new T.BufferGeometry()
  const points = []
  for (let i = 0; i < (software ? 1400 : 4800); i++) points.push(rand() * 20, rand() * 10, rand() * 20)
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const material = new T.ShaderMaterial({
    uniforms: { ...light.uniforms },
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      #include <packing>
      uniform mat4 handView;
      uniform sampler2D handDepth,powerMap,dimmer;
      uniform vec2 sizeXZ;
      uniform vec3 heading[5],carried[5],radiance[4];
      uniform vec4 sources[4];
      uniform int lightCount,sightMode;
      uniform float echoTime;
      varying vec3 tint;
      ${flashGLSL}
      void main(){
        float seed=fract(dot(position,vec3(3.14,7.13,9.81)));
        float t=echoTime*(.41+seed*.59);
        vec3 drift=vec3(.31*sin(t+position.z),-.167*t,.38*cos(t*.81+position.y));
        vec3 period=vec3(20.,10.,20.);
        vec3 d=mod(position+drift-cameraPosition+period*.5,period)-period*.5;
        vec3 at=cameraPosition+d;
        float reach=length(d);
        float fade=(1.-smoothstep(7.,9.9,reach))*smoothstep(.39,.83,reach);
        fade*=1.-smoothstep(3.4,4.94,abs(d.y));
        vec2 uv=at.xz/sizeXZ+.5;
        vec2 grid=textureLod(powerMap,uv,0.).rg;
        float lit=1.-clamp(textureLod(dimmer,uv,0.).r+grid.g-(grid.r-.502)*2.24,0.,1.);
        vec3 flux=vec3(0.);
        for(int i=0;i<4;i++){
          vec3 delta=at-sources[i].xyz;
          float r2=dot(delta,delta);
          if(sources[i].w>0.&&delta.y<0.&&r2<18.&&!wall(sources[i].xyz,delta))
            flux+=radiance[i]*.118*lit/(1.+r2);
        }
        if(sightMode==1){
          float beam=beamPower(at-lampOrigin,lampAxis);
          if(beam>0.){
            vec4 clip=handView*vec4(at,1.);
            vec3 q=clip.xyz/clip.w;
            if(q.z<unpackRGBAToDepth(textureLod(handDepth,q.xy,0.)))flux+=vec3(.87,.93,1.)*beam;
          }
        }
        for(int k=0;k<5;k++){
          if(k>=lightCount)break;
          vec3 delta=at-carried[k];
          float beam=beamPower(delta,heading[k]);
          if(beam>0.&&!wall(carried[k],delta))flux+=vec3(.87,.93,1.)*beam;
        }
        tint=flux*fade*(.16+.42*seed)*(.7+.3*sin(3.82*t+position.x));
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        gl_PointSize=clamp((3.+6.*seed)/reach,1.,6.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float f=max(0.,1.-dot(d,d)*4.);
        gl_FragColor=vec4(tint*f*f,1.);
        #include <colorspace_fragment>
      }`,
  })
  const dust = new T.Points(geometry, material)
  dust.frustumCulled = false
  return dust
}
