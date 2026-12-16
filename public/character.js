import * as T from '/three/build/three.module.min.js'
import { textureAsset } from './assets.js'
import { enamel } from './enamel.js'
import { chitin } from './sculpt.js'
import { actorSight } from './vision.js'

const sheets = new Map()
function sheet(name) {
  if (!sheets.has(name)) {
    const t = textureAsset(name)
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 8
    t.flipY = false
    sheets.set(name, t)
  }
  return sheets.get(name)
}

// Registered view detail belongs to the skin in bind space. Its contribution
// fades at an occlusion boundary or a UV cut. Pigment on the closed mesh
// continues across those seams and into the undersides of the limbs.
export function characterMaterial(k) {
  const marine = k === 5
  const reverse = !marine && k !== 3
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
  const plate = sheet(marine ? 'eva' : k === 3 ? 'luna' : 'swarm')
  const back = reverse ? sheet('dorsal') : null
  mat.customProgramCacheKey = () => (marine ? 'pressure' : reverse ? 'carapace' : 'wing')
  mat.onBeforeCompile = (s) => {
    s.uniforms.detailSheet = { value: plate }
    s.uniforms.surfaceGrain = { value: marine ? enamel : chitin }
    s.uniforms.form = { value: k }
    if (reverse) s.uniforms.reverseSheet = { value: back }
    const both =
      'varying vec4 samplePoint; varying vec3 bindPoint,facet;\n' +
      (reverse ? 'varying vec3 reversePoint;\n' : '')
    s.vertexShader =
      both +
      (reverse ? 'attribute vec3 dorsal;\n' : '') +
      'attribute float visibleWeight,cavity;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      ${reverse ? 'reversePoint=dorsal;' : ''}
      samplePoint=vec4(uv,visibleWeight,cavity);
      bindPoint=position; facet=abs(normal);
      #include <begin_vertex>
    `,
      )
    s.fragmentShader =
      both +
      (reverse ? 'uniform sampler2D reverseSheet;\n' : '') +
      'uniform sampler2D detailSheet,surfaceGrain; uniform float form;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
       #include <color_fragment>
       vec3 weights=pow(facet,vec3(4.)); weights/=max(.0001,dot(weights,vec3(1.)));
       vec3 p=bindPoint;
       vec3 tile=p*1.77;
       float grain=texture2D(surfaceGrain,tile.xy).r*weights.z+
                   texture2D(surfaceGrain,tile.zy).r*weights.x+
                   texture2D(surfaceGrain,tile.xz).r*weights.y;
       float pores=texture2D(surfaceGrain,(p.xy+p.z*vec2(.41,.67))*4.74).r;
       vec4 texel=texture2D(detailSheet,samplePoint.xy);
       float validity=smoothstep(.035,.768,samplePoint.z)*smoothstep(.35,.92,texel.a);
       vec3 pigment=mix(diffuseColor.rgb,texel.rgb,validity*.948);
       ${
         reverse
           ? `
       vec4 rear=texture2D(reverseSheet,reversePoint.xy);
       float coverage=smoothstep(.049,.78,reversePoint.z)*smoothstep(.4,.928,rear.a);
       pigment=mix(pigment,rear.rgb,coverage*(.931-.667*validity));
       validity=max(validity,coverage);
       `
           : ''
       }
       float lightness=dot(pigment,vec3(.263,.654,.083));
       float edge=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));
       float recess=samplePoint.w;
       float relief=lightness*.31+.17*grain+.15*pores;
       vec3 tint=vec3(1.);
       float rough=.574,metal=.05;
       ${
         marine
           ? `
       float porcelain=smoothstep(.098,.37,lightness);
       float dark=1.-smoothstep(.037,.122,lightness);
       vec2 lensPoint=abs(vec2(p.x/.105,(p.y-1.799)/.06));
       float lens=(1.-smoothstep(.86,1.09,dot(pow(lensPoint,vec2(2.564)),vec2(1.))))*step(p.z,-.154);
       float scratches=smoothstep(.67,.919,pores*.81+grain*.32);
       pigment*=vec3(.965,1.,1.037)*(.79+.28*grain+.19*pores);
       pigment*=1.-.27*scratches*porcelain;
       float rescue=smoothstep(.097,.32,pigment.r-pigment.b)*smoothstep(.19,.24,abs(p.x));
       pigment=mix(pigment,pigment*vec3(1.18,.57,.29),rescue);
       pigment=mix(pigment,vec3(.012,.025,.038)+pigment*vec3(.64,.81,1.),dark*.34);
       rough=clamp(.537+.26*dark-.07*porcelain+.23*(pores-.5),.32,.93);
       metal=.28-.19*dark+.086*porcelain;
       tint=vec3(.91,1.01,1.12);
       if(lens>.0){
         vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normalize(vNormal)),viewMatrix);
         float high=smoothstep(-.316,.52,r.y);
         vec3 glass=mix(vec3(.019,.005,.004),vec3(.471,.159,.018),high);
         glass*=.63+.5*smoothstep(.0,.098,pigment.r);
         float strip=1.-smoothstep(.005,.057,abs(r.y-.31));
         glass+=vec3(.53,.41,.23)*strip*smoothstep(.087,.128,abs(fract(atan(r.x,r.z)*2.33)-.5));
         for(int i=0;i<4;i++){
           if(sources[i].w<=.01)break;
           vec3 delta=sources[i].xyz-shadePosition;
           glass+=pow(max(0.,dot(normalize(delta),r)),79.)*radiance[i]/(1.+dot(delta,delta));
         }
         glass+=vec3(.084,.123,.126)*edge*edge;
         pigment=mix(pigment,glass,lens);
         rough=mix(rough,.19,lens);
         relief*=1.-.976*lens;
         tint=mix(tint,vec3(1.64,1.13,.56),lens);
       }`
           : `
       float bone=smoothstep(.228,.622,lightness);
       float sinew=smoothstep(.015,.177,pigment.r-pigment.g)*(1.-bone);
       float cuticle=1.-max(sinew,bone);
       pigment*=mix(vec3(.94,1.,1.14),vec3(1.12,.88,.91),sinew);
       pigment*=.624+.433*grain+.219*pores;
       if(form==1.)pigment*=1.-.39*smoothstep(.139,.47,lightness);
       ${
         reverse
           ? `if(form==2.){
          // Wrap a patch of vascular tissue across all three gas chambers,
          // even at the tangent of their two registered camera views.
          float sac=smoothstep(1.018,1.269,p.y+.041*(pores-.5));
          vec3 chamber=p*1.28+sin(p.yzx*7.45)*.048;
          vec3 tissue=vec3(0.);
          vec3 axis=abs(fract(chamber)-.5);
          tissue+=weights.x*texture2D(reverseSheet,vec2(.209,.528)+.204*axis.zy).rgb;
          tissue+=weights.y*texture2D(reverseSheet,vec2(.209,.528)+.204*axis.xz).rgb;
          tissue+=weights.z*texture2D(reverseSheet,vec2(.209,.528)+.204*axis.xy).rgb;
          vec3 membraneColor=tissue*vec3(.73,1.07,.369);
          pigment=mix(pigment*.792,membraneColor*(.658+.52*grain+.24*edge),sac*.827);
          relief=mix(relief,.31*tissue.g+.177*pores,sac);
          vec2 mouth=vec2(p.x,(p.y-.536)*.9);
          float radius=length(mouth);
          float lip=(1.-smoothstep(.13,.17,radius))*(1.-smoothstep(-.928,-.801,p.z));
          float fold=.5+.5*cos(atan(mouth.y,mouth.x)*19.+radius*29.+pores*1.65);
          float throat=smoothstep(.022,.13,radius);
          vec3 membrane=vec3(.247,.063,.038)*(.31+.61*fold+grain*.38);
          pigment=mix(pigment,mix(vec3(.009,.002,.004),membrane,throat),lip);
          relief+=lip*throat*fold*.34;
          cuticle=max(sac,cuticle);
       }`
           : ''
       }
       if(form==3.)pigment*=vec3(.87,1.12,1.19);
       if(form==0.)pigment*=vec3(.73,.868,1.015);
       if(form==4.)pigment*=vec3(.895,.935,.98);
       float coat=pow(clamp(edge,0.,1.),2.)*cuticle;
       pigment+=coat*(.14*pigment+vec3(.003,.008,.012));
       rough=.708-.108*cuticle-.067*bone+.153*(grain-.46);
       tint=mix(vec3(1.13,.73,.61),vec3(.64,1.13,1.38),cuticle);
       `
       }
       diffuseColor.rgb=pigment*(1.-.68*recess)/(1.+.58*lightness);
    `,
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace(
          '#include <normal_fragment_maps>',
          'normal=reliefNormal(-vViewPosition,normal,relief,.0038);',
        )
    actorSight(s, marine, 'tint')
  }
  return mat
}
