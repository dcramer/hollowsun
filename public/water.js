import * as T from '/three/build/three.module.min.js'
import { poolDepth } from './acoustics.js'

// A contact emits ballistic droplets and a travelling wave. Drawing the droplets
// in a single batch keeps the cost independent of the number of players.
const count = 8
export function water(scene, light, texture) {
  const waves = light.uniforms.waves.value
  const geo = new T.BufferGeometry()
  const seeds = []
  for (let i = 0; i < count; i++)
    for (let j = 0; j < 21; j++) {
      const a = j * 2.4 + i
      seeds.push(Math.cos(a), Math.sin(a), ((13 * j + i * 5) % 21) / 21, i)
    }
  geo.setAttribute('drop', new T.Float32BufferAttribute(seeds, 4))
  geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((seeds.length / 4) * 3), 3))
  const material = new T.ShaderMaterial({
    uniforms: { ...light.uniforms, shape: { value: texture } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 drop;
      uniform vec4 waves[8]; uniform float time;
      varying float fade;
      varying vec2 coord;
      void main(){
        vec4 hit=waves[int(drop.w)];
        float t=max(0.,time-hit.z-.043*drop.z);
        float h=t*(hit.w*(.86+drop.z*1.35)-4.905*t);
        vec3 center=vec3(hit.x,h+.014,hit.y);
        center.xz+=drop.xy*(.055+t*(1.43-drop.z)*hit.w);
        vec4 v=viewMatrix*vec4(center,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((5.+drop.z*8.)/max(.25,-v.z),1.2,6.5);
        fade=h>0.?smoothstep(0.,.049,h)*(.26+.74*drop.z):0.;
        coord=center.xz;
      }`,
    fragmentShader: `
      uniform sampler2D shape,dimmer,powerMap;
      uniform vec2 sizeXZ;
      varying float fade; varying vec2 coord;
      void main(){
        vec2 uv=coord/sizeXZ+.5;
        vec2 power=texture2D(powerMap,uv).rg;
        float light=clamp(1.-texture2D(dimmer,uv).r+2.*(power.r-.502)-power.g,0.,1.);
        vec3 color=mix(vec3(.36,.58,.72),vec3(.97,.28,.081),1.-smoothstep(2.,9.,length(coord)));
        gl_FragColor=vec4(color,texture2D(shape,gl_PointCoord).a*fade*light);
        #include <colorspace_fragment>
      }`,
  })
  const drops = new T.Points(geo, material)
  drops.frustumCulled = false
  scene.add(drops)
  let next = 0
  function step(p, weight, side = 0) {
    const wet = poolDepth(p)
    if (wet < 0.12) return
    const stride = side * (p.t ? [0.11, 0.32, 0.17, 0.13, 0.48][p.k] : 0.14)
    waves[next++ % count].set(
      p.x + stride * Math.cos(p.yaw),
      p.z + stride * Math.sin(p.yaw),
      light.time.value,
      wet * weight * (p.t ? [0.55, 0.98, 0.88, 0.61, 1.41][p.k] : 0.93),
    )
  }
  return { drops, step }
}

// Intersect the reflected ray with the real positions of the egg and pendant
// lights. This also works when the source is above the top of the screen.
export const waterGLSL = `
  uniform vec4 waves[8];
  uniform float solar;
  vec3 surfaceLight(vec3 at,vec3 eye,vec2 stone, float edge, float wet){
    float nave=1.-smoothstep(5.6,10.8,length(at.xz*vec2(.78,1.)));
    float cistern=1.-smoothstep(6.9,13.3,length((at.xz+vec2(6.25,32.5))*vec2(.74,1.)));
    float pool=max(nave,cistern);
    if(pool<.01 || at.y>.1 || eye.y<=.001)return vec3(0.);
    vec2 p=at.xz;
    float grain=texture2D(deck,p*.21+vec2(.023,.011)*time).g;
    vec2 n=.008*sin(p.xy*vec2(14.,18.)+time*2.+grain*32.)
          +.005*sin(p.yx*vec2(42.,51.)-time*2.31+grain*14.);
    if(cistern>.01){
      // Stagger runoff from the vault. Each ring dies inside its cell.
      vec2 grid=p*.89;
      vec2 seed=fract(sin(vec2(dot(floor(grid),vec2(17.,91.)),dot(floor(grid),vec2(63.,23.))))*1794.);
      vec2 d=fract(grid)-.5+(seed-.5)*.31;
      float r=length(d);
      float t=fract(time*(.52+seed.y*.38)+seed.x);
      float crest=r-.43*t;
      n+=cistern*d/max(.01,r)*.077*cos(crest*109.)*exp(-abs(crest)*51.-2.6*t)
          *smoothstep(.0,.046,t)*(1.-smoothstep(.25,.33,r));
    }
    for(int i=0;i<8;i++){
      vec4 hit=waves[i];
      float t=time-hit.z;
      if(t<0.||t>1.37)continue;
      vec2 d=p-hit.xy;
      float r=length(d);
      float crest=r-.09-1.21*t;
      float size=.022+.135*t;
      n+=d/max(.01,r)*cos(crest*43.)*.106*hit.w*exp(-abs(crest)/size-1.83*t);
    }
    n+=clamp(stone*1.84,vec2(-.21),vec2(.21))*(.36-.23*wet);
    vec3 reflected=reflect(-eye,normalize(vec3(n.x,1.,n.y)));
    vec3 result=vec3(.0);
    // Break up the vertical moonlight into thin lines across rough water.
    for(int i=0;i<4;i++){
      vec4 high=galleries[i];
      if(high.x>200.)break;
      float toward=dot(reflected.xz,high.zw);
      if(toward>-.001)continue;
      float ray=dot(high.xy-p,high.zw)/toward;
      if(ray<=0.||ray>24.)continue;
      vec3 atPane=at+reflected*ray;
      float u=dot(atPane.xz-high.xy,vec2(high.w,-high.z));
      float edge=1.-smoothstep(2.65,3.45,abs(u));
      float gate=1.-smoothstep(1.88,3.2,abs(atPane.y-10.42));
      result+=highGlass[i]*vec3(.17,.31,.39)*galleryGain[i]*gate*edge*(.12+.88*smoothstep(.12,.59,abs(cos(u*1.45))));
    }
    if(nave>.0){
      vec3 target=vec3(0.,7.84,0.)-at;
      float projection=dot(target,reflected);
      float gap=length(target-projection*reflected);
      float rim=exp(-abs(gap-2.96)*2.55);
      float core=exp(-gap*.46);
      result+=vec3(1.,.095,.022)*solar*(1.7*rim+.29*core)*nave*step(0.,projection);
      // A broken reflection of the column of falling cinders under the shell.
      vec2 right=normalize(vec2(eye.z,-eye.x)+.00001);
      float width=dot(p,right)+dot(right,n)*length(p)*3.7;
      float pillar=exp(-abs(width)*2.89)*smoothstep(-1.,1.,dot(p,eye.xz))*(1.-smoothstep(5.4,11.,length(p)));
      result+=vec3(.77,.046,.007)*solar*nave*pillar*(.34+grain*5.24);
    }
    for(int j=0;j<6;j++){
      vec4 s=braziers[j];
      vec3 delta=s.xyz-at;
      float dist=dot(delta,reflected);
      float gap=length(delta-dist*reflected);
      if(gap>2.2||dist<.0)continue;
      result+=vec3(.74,.38,.106)*s.w*exp(-gap*2.91);
    }
    return result*pool*(.24+.76*wet)*(.61+edge*1.44);
  }
`
