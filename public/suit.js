import * as T from '/three/build/three.module.min.js'
import { textureAsset } from './assets.js'
import { enamel } from './enamel.js'
import { actorSight } from './vision.js'

// Stencils are projected onto the original pressings before skinning. The
// numerals and checks turn with the shoulder, never with the camera.
function suitTransfers() {
  const face = document.createElement('canvas')
  face.width = 1024
  face.height = 512
  const ctx = face.getContext('2d')
  ctx.fillStyle = '#0d1418'
  ctx.textAlign = 'center'
  ctx.font = '900 324px sans-serif'
  ctx.fillText('09', 512, 342, 506)
  ctx.fillRect(741, 109, 98, 16)
  ctx.fillRect(741, 140, 68, 11)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillRect(0, 224, 1024, 11)
  ctx.globalCompositeOperation = 'source-over'
  ctx.font = 'bold 58px sans-serif'
  ctx.fillText('V A N G U A R D    /    K E S T R E L', 512, 426, 686)
  for (let i = 0; i < 25; i++) ctx.fillRect(33 + i * 7.73, 78, (i % 3) + 2, 53 + (i % 4) * 5)
  const map = new T.CanvasTexture(face)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
let transfers
// The atlas coordinate stores a finish index. Project the grain in bind
// space so it follows a planted leg or a folding wing as the joints turn.
export function suit(marine) {
  const grain = marine ? enamel : textureAsset('chitin')
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  const finish = marine ? enamel : textureAsset('sinew')
  finish.wrapS = finish.wrapT = T.RepeatWrapping
  const material = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true })
  material.customProgramCacheKey = () => (marine ? 'eva' : 'brood')
  material.onBeforeCompile = (s) => {
    if (marine) s.uniforms.stencilMap = { value: (transfers ??= suitTransfers()) }
    s.uniforms.micro = { value: grain }
    s.uniforms.finishTex = { value: finish }
    const vars = 'varying vec3 origin,blendAxis; varying vec2 coating;\n'
    s.vertexShader =
      vars +
      'attribute float cavity;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
 origin=position; blendAxis=abs(normal); coating=vec2(uv.x*16.,cavity);
 #include <begin_vertex>`,
      )
    s.fragmentShader =
      vars +
      'uniform sampler2D micro,finishTex,stencilMap;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 vec3 w=pow(blendAxis,vec3(4.)); w/=max(.001,w.x+w.y+w.z);
 vec3 p=origin*${marine ? '1.63' : '1.12'};
 float flake=texture2D(micro,p.zy).r*w.x+texture2D(micro,p.xz).r*w.y+texture2D(micro,p.xy).r*w.z;
 float rough=texture2D(micro,vec2(p.x+.61*p.z,p.y+.48*p.z)*3.8).r;
 float coat=floor(coating.x+.5);
 float sheen=step(1.5,coat)*(1.-step(3.5,coat));
 float edge=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);
 vec3 tint=vec3(1.);
 vec3 st=p*vec3(.59,.87,.59);
 vec3 patina=texture2D(finishTex,st.zy).rgb*w.x+texture2D(finishTex,st.xz).rgb*w.y+texture2D(finishTex,st.xy).rgb*w.z;
 float grain=flake*.61+rough*.39;
 float ridge=grain*.58+patina.r*.42;
 diffuseColor.rgb*=1.-coating.y*.79;
 ${
   marine
     ? `
 float ax=abs(origin.x);
 float dirt=texture2D(micro,(origin.xy+origin.z*vec2(.79,-.31))*4.35).b;
 float chip=smoothstep(.749,.918,rough*.62+flake*.31+.22*dirt);
 float painted=step(.18,diffuseColor.g);
 if(coat==5. || coat==4.){
    float strip=0., join=0.;
    vec2 artUV=vec2(-1.);
    if(coat==5.){
      float t=origin.y+.325*(ax-.302);
      strip=1.-smoothstep(.017,.02,abs(t-1.438));
      strip+=1.-smoothstep(.002,.004,abs(t-1.468));
      join=1.-smoothstep(.0012,.003,abs(t-1.411));
      float roll=atan(-origin.z-.034,ax-.29);
      artUV=vec2(.5+(roll-.43)*sign(origin.x)*.486,.5+(t-1.514)*10.65);
    }else if(origin.y>.994){
      vec2 h=vec2(ax,origin.y-.26*ax);
      strip=(1.-smoothstep(.007,.009,abs(h.x-.126)))*step(origin.x,0.);
      join=max(1.-smoothstep(.0008,.0023,abs(h.y-1.337)),1.-smoothstep(.001,.003,abs(h.x-.071)));
    }else{
      float y=origin.y+ax*.22;
      strip=1.-smoothstep(.009,.012,abs(y-.709));
      strip+=1.-smoothstep(.003,.005,abs(y-.357));
      join=max(1.-smoothstep(.0007,.0026,abs(y-.727)),1.-smoothstep(.001,.002,abs(ax-.251)));
      if (origin.z<-.115)artUV=vec2(.5+(-origin.x+sign(origin.x)*.186)*7.85,.5+(y-.772)*15.72);
    }
    vec4 badge=texture2D(stencilMap,clamp(artUV,0.,1.));
    vec3 enamel=mix(diffuseColor.rgb,vec3(.895,.099,.016),min(strip,1.)*(1.-chip));
    diffuseColor.rgb=mix(enamel,badge.rgb,badge.a*(1.-.53*chip));
    diffuseColor.rgb*=1.-.82*join;
    ridge-=.36*join;
 }
 float ceramic=smoothstep(.111,.52,diffuseColor.g);
 float soil=smoothstep(.44,.91,patina.b);
 float rasp=smoothstep(.76,.97,grain+soil*.073);
 float bevel=1.-smoothstep(.81,.996,max(blendAxis.x,max(blendAxis.y,blendAxis.z)));
 float wear=clamp(rasp*.61+.076*bevel+.58*coating.y+chip*.72+.24*soil*dirt,0.,1.);
 diffuseColor.rgb*=mix(.91,.475,ceramic)*(.53+.71*grain+.3*patina.g-.41*soil);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.042,.058),wear*painted);
 float abrasion=smoothstep(.594,.837,.6*grain+.54*dirt+.082*bevel);
 diffuseColor.rgb*=1.-abrasion*.32*painted;
 diffuseColor.rgb*=1.-.32*(1.-smoothstep(.058,.195,origin.y));
 ridge=ridge*.17+grain*.19+rasp*.34+patina.g*.19-chip*.19;
 if(coat==6.){
    float weave=sin(768.*(p.y+p.x))*sin(768.*(p.x-p.y));
    diffuseColor.rgb*=.74+.26*weave;
    tint=vec3(.29,.37,.44);
 }
 if(coat==3.)diffuseColor.rgb*=vec3(.31,1.24,1.318);
 if(coat==2.){
 // The pressure lens reflects a broken strip of cold work lights.
 // This changes the albedo only. It cannot show through a blackout.
 vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normalize(vNormal)),viewMatrix);
 float band=smoothstep(-.16,.35,r.y);
 float az=atan(r.x,r.z)*1.91;
 float windows=smoothstep(.066,.12,abs(fract(az)-.5));
 float strip=(1.-smoothstep(.016,.044,abs(r.y-.34)))*windows;
 float line=(1.-smoothstep(.004,.016,abs(r.y-.245)))*windows;
 float gradient=smoothstep(-.126,.164,r.y)*(1.-smoothstep(.47,.88,r.y));
 float blaze=pow(max(0.,r.y),5.);
 diffuseColor.rgb=mix(vec3(.034,.008,.008),vec3(.91,.31,.039),.024+.41*band+.39*edge+.29*blaze);
 diffuseColor.rgb*=vec3(.81,.79,.76)*(.42+.99*gradient);
 diffuseColor.rgb+=vec3(.071,.23,.294)*edge*gradient;
 diffuseColor.rgb+=vec3(.68,.59,.42)*(strip*.53+line*.21);
 for(int i=0;i<4;i++){
   if(sources[i].w<=.01)break;
   vec3 delta=sources[i].xyz-shadePosition;
   float hit=pow(max(0.,dot(normalize(delta),r)),59.);
   diffuseColor.rgb+=hit*radiance[i]/(1.+dot(delta,delta));
 }
 tint=vec3(1.68,1.04,.34);
 ridge*=.012;
 }`
     : `
 float ivory=smoothstep(.3,.68,diffuseColor.g);
 float porous=1.-.59*ivory;
 float scar=1.-smoothstep(.23,.57,patina.r+.31*rough);
 float flesh=smoothstep(.063,.233,diffuseColor.r-diffuseColor.g)*(1.-ivory);
 diffuseColor.rgb*=mix(vec3(.19+.91*grain+patina.r*.85),vec3(.21+.83*grain)+patina*1.36,flesh);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.45,.27,.225),scar*(.84-.47*ivory));
 diffuseColor.rgb*=porous;
 // Sclerotised chitin has a cool grazing reflection. The tension between
 // plates stays warm and matt. Fine pigment is attached to the rest pose.
 vec3 striation=origin*vec3(2.4,1.19,.64);
 float fibre=texture2D(micro,striation.xy+striation.z*.36).g;
 float fissure=smoothstep(.42,.63,fibre+.19*rough);
 diffuseColor.rgb*=mix(vec3(.74,.82,.97),vec3(1.017,.97,.902),fissure);
 diffuseColor.rgb*=1.-.24*flesh;
 if(coat==7.){
   float web=.5+.5*cos(origin.x*107.+sin(origin.z*31.)*2.+p.y*37.);
   diffuseColor.rgb=mix(vec3(.109,.047,.322),vec3(.046,.541,.563),smoothstep(-.23,.55,origin.z+fibre*.23));
   diffuseColor.rgb*=.77+.29*web+.31*rough;
   diffuseColor.rgb+=vec3(.068,.239,.224)*pow(web,8.)*fissure;
   sheen=.85;
 }
 diffuseColor.rgb*=mix(vec3(.74,.87,1.28),vec3(1.),max(flesh,ivory));
 tint=mix(vec3(1.27,.79,.83),vec3(.63,1.11,1.39),sheen);
 diffuseColor.rgb*=1.+sheen*edge*.77;
 ridge=(grain*.48+patina.r*.29+scar*.17)*(1.-.54*ivory);
 if(coat==8.) {
    // The inflated skin is thin along the veins. Warm scatter recedes
    // around each tense edge, with all brightness supplied by the room.
    float fluid=smoothstep(.27,.77,fibre*.33+grain*.39+patina.r*.47);
    vec3 serum=mix(vec3(.221,.037,.008),vec3(.964,.548,.048),fluid);
    diffuseColor.rgb=serum*(.31+.55*fissure+.39*grain)*(1.-edge*.83)*(1.-coating.y*.81);
    tint=vec3(1.54,.98,.39);
    ridge*=.38;
    sheen=.76;
 }
 if(coat==3.) {
    float r=abs(dot(normalize(vNormal),normalize(vViewPosition)));
    float pupil=smoothstep(.89,.992,r);
    diffuseColor.rgb=mix(vec3(.032,.009,.002),vec3(.83,.081,.006),smoothstep(.31,.93,r));
    diffuseColor.rgb*=1.-pupil*.94;
    diffuseColor.rgb+=vec3(.31,.163,.052)*smoothstep(.98,1.,r);
    ridge*=.018;
    tint=vec3(1.57,.76,.2);
 }
 `
 }
 `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          'float metalnessFactor=' + (marine ? '.26+.33*sheen;' : '.045;'),
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(.825-grain*.46-sheen*.223,.26,.89);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          'normal=reliefNormal(-vViewPosition,normal,ridge,mix(.0068,.0033,sheen));',
        )
    actorSight(s, marine, 'tint')
  }
  return material
}
