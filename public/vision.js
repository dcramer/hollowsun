import { constrainLight } from './lamp.js'
import { probeGLSL } from './probes.js'
import { finishGLSL } from './finish.js'
import { shaftGLSL } from './gallery.js'
import { raster, groundAt } from './layout.js'
import { eyeHeight } from './world.js'
import * as T from '/three/build/three.module.min.js'
import { recess, cols, rows } from './scouting.js'

// One visibility field is sampled by the stone, the soldiers and the Brood.
// Keep it in world space as the player walks, turns or changes mode.
const vectorArray = (n, Type) => ({ value: Array.from({ length: n }, () => new Type()) })
const vision = {
  galleries: vectorArray(4, T.Vector4),
  galleryGain: { value: new T.Vector4() },
  sacs: vectorArray(10, T.Vector4),
  sparks: vectorArray(2, T.Vector4),
  energyRGB: vectorArray(2, T.Color),
  braziers: vectorArray(6, T.Vector4),
  strikePoint: vectorArray(6, T.Vector2),
  lightCount: { value: 0 },
  drills: vectorArray(5, T.Vector3),
  carried: vectorArray(5, T.Vector3),
  heading: vectorArray(5, T.Vector3),
  obstructions: { value: null },
  echoTime: { value: 0 },
  growthAge: { value: 0 },
  powerMap: { value: null },
  dimmer: { value: null },
  sightMode: { value: 0 },
  lampOrigin: { value: new T.Vector3() },
  lampAxis: { value: new T.Vector3(0, 0, -1) },
  sizeXZ: { value: new T.Vector2() },
}
export function bakeShade(map) {
  const width = 528,
    height = 304
  const bytes = new Uint8Array(width * height)
  for (let i = 0; i < bytes.length; i++) {
    const x = ((((i % width) + 0.5) / width) * 2 - 1) * map.w,
      z = (((Math.floor(i / width) + 0.5) / height) * 2 - 1) * map.d
    bytes[i] = 255 * recess(map, { x, z })
  }
  const tex = new T.DataTexture(bytes, width, height, T.RedFormat)
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  vision.dimmer.value?.dispose()
  vision.dimmer.value = tex
  vision.powerMap.value?.dispose()
  const grid = new T.DataTexture(new Uint8Array(cols * rows * 4), cols, rows, T.RGBAFormat)
  for (let i = 0; i < cols * rows; i++) grid.image.data[4 * i] = 128
  grid.magFilter = grid.minFilter = T.LinearFilter
  grid.needsUpdate = true
  vision.powerMap.value = grid
  vision.obstructions.value?.dispose()
  const depth = new T.DataTexture(new Uint8Array(width * height), width, height, T.RedFormat)
  vision.obstructions.value = depth
  vision.sizeXZ.value.set(map.w * 2, map.d * 2)
}
const viewer = new T.Vector3()
export function eyes(p, comm, map, players, time, actors) {
  const nearest = map.lamps
    .slice()
    .sort((a, b) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 - ((b.x - p.x) ** 2 + (b.z - p.z) ** 2))
  for (let i = 0; i < 6; i++) {
    const l = nearest[i]
    vision.braziers.value[i].set(l.x, l.y, l.z, l.power)
    vision.strikePoint.value[i].set(l.fx, l.fz)
  }
  const depth = vision.obstructions.value,
    stamp = [map.phase, ...map.forts.concat(map.sites).map((b) => b.id + '-' + Math.round(b.h * 8))].join('/')
  if (depth.userData.stamp !== stamp) {
    const { data, width, height } = depth.image
    data.fill(0)
    for (const b of map.bridges)
      raster(map, b, width, height, (i) => {
        const x = ((((i % width) + 0.5) / width) * 2 - 1) * map.w
        data[i] = (groundAt(map, x, b.z) * 255) / 13
      })
    for (const b of [...map.solids, ...map.forts, ...map.sites]) {
      raster(map, b, width, height, (i) => (data[i] = Math.max(data[i], Math.min(255, (b.h * 255) / 13))))
    }
    depth.userData.stamp = stamp
    depth.needsUpdate = true
  }
  let n = 0
  for (const q of players) {
    if (q.t || q.id === p.id || !q.hp || !q.vision || n >= 5) continue
    const actor = actors.get(q.id)
    const lamp = actor?.userData.lamp
    if (comm || !actor?.visible || !lamp?.visible) continue
    const origin = vision.carried.value[n]
    lamp.getWorldPosition(origin)
    viewer.copy(actor.position)
    viewer.y += eyeHeight(map, q)
    constrainLight(map, viewer, origin)
    vision.heading.value[n++].set(0, 0, -1).transformDirection(lamp.matrixWorld)
  }
  vision.lightCount.value = n
  vision.echoTime.value = time
  for (let i = 0; i < map.points.length; i++) {
    const n = map.points[i],
      powered = (map.current?.[i] || 0) > 0
    vision.drills.value[i].set(n.x, n.z, powered ? 1 - map.faults[i] : 0)
  }
  const grid = vision.powerMap.value
  vision.growthAge.value = Math.max(0, time - (grid.userData.changed ?? time))
  if (map.voltage && grid.userData.signature !== map.signature) {
    const data = grid.image.data
    for (let i = 0; i < map.voltage.length; i++) {
      const j = i * 4
      const from = data[j + 2],
        to = Math.max(0, ((128 - data[j]) * 255) / 127)
      data[j] = Math.round(128 + 127 * map.voltage[i])
      data[j + 1] = Math.round(255 * map.outage[i])
      const target = Math.round(Math.max(0, -map.voltage[i]) * 255)
      const t = Math.min(1, vision.growthAge.value / (to < from ? 0.78 : 0.21))
      data[j + 2] = grid.userData.signature == null ? target : Math.round(from + (to - from) * t)
      // Pigment outlives the supply. Stranded tissue loses the hot pulse
      // first, then the last colour drains away along the curling edge.
      data[j + 3] = map.sap && !map.sap[i] ? Math.round(186 * (target / 255) ** 2) : target
    }
    vision.growthAge.value = 0
    grid.userData.changed = time
    grid.userData.signature = map.signature
    grid.needsUpdate = true
  }
  vision.sightMode.value = comm ? -1 : p.t ? (p.vision ? 3 : 2) : p.vision && p.hp && !p.morph ? 1 : 0
}
export const flashGLSL = `
  uniform vec3 lampOrigin,lampAxis;
  uniform vec4 sparks[2];
  // One angular emission profile for the glass, air and receiving surfaces.
  // Broad feathering around a more tightly focused opal core. The lip of
  // the reflector separates a little warm light into the outer spill.
  float beamPower(vec3 delta,vec3 axis){
    float along=dot(delta,axis);
    if(along<=0.||along>17.)return 0.;
    float radial=length(delta-axis*along)/(.031+along);
    if(radial>.54)return 0.;
    float rim=exp(-abs(radial-.32)*63.);
    float core=exp(-radial*radial*37.);
    float shoulder=1.-smoothstep(.274,.424,radial);
    float spill=1.-smoothstep(.31,.54,radial);
    float flux=.59*core+.38*shoulder+.142*spill+.086*rim;
    return flux*(1.-smoothstep(8.,17.,along))/(1.+.034*along*along);
  }
  uniform vec3 energyRGB[2];
  uniform sampler2D obstructions;
  bool wall(vec3 p0,vec3 dp){
    for(int j=1;j<9;j++){
      vec3 at=p0+dp*(float(j)/9.);
      if(textureLod(obstructions,at.xz/sizeXZ+.5,0.).r*13.>at.y+.08)return true;
    }
    return false;
  }
  // A short event has its own light budget so it cannot evict a fixture.
  float falloff(vec3 delta,float radius){
    float d2=dot(delta,delta);
    if(d2>=radius*radius)return 0.;
    float f=1.-d2/(radius*radius);
    return f*f/(.63+d2);
  }
`
export const sightGLSL = `
 ${shaftGLSL}
 ${finishGLSL}
 uniform vec4 sources[4];
 uniform vec4 sacs[10];
 uniform vec3 radiance[4];
 uniform vec4 housings[4];
 uniform sampler2D dimmer,powerMap;

 uniform vec4 braziers[6];
 uniform vec2 strikePoint[6];
 uniform int lightCount;
 uniform vec3 carried[5],heading[5],drills[5];
 uniform float echoTime;
 uniform vec2 sizeXZ;
 ${flashGLSL}

 uniform int sightMode;
        uniform sampler2D depthAtlas;
        uniform mat4 shadowProjection;
        uniform mat4 handView,pendantView;
        uniform sampler2D handDepth,pendantDepth;
        uniform sampler2D keyDepth;
        uniform mat4 keyView;
        uniform bool keyActive;
        float litSample(sampler2D atlas,vec3 uv){
          float depth=unpackRGBAToDepth(texture2D(atlas,uv.xy));
          return smoothstep(-.00127,-.00031,depth-uv.z);
        }
        float lampShadow(sampler2D atlas,mat4 transform,vec3 point){
          vec4 q=transform*vec4(point,1.);
          if(q.w<=.001)return 0.;
          vec3 uv=q.xyz/q.w;
          if(any(greaterThan(abs(uv-.5),vec3(.5))))return 0.;
          vec2 stepSize=vec2(.00083,0.);
          return .25*(litSample(atlas,uv+stepSize.xyy)+litSample(atlas,uv-stepSize.xyy)+
            litSample(atlas,uv+stepSize.yxy)+litSample(atlas,uv-stepSize.yxy));
        }

 vec3 inspectionLight(vec3 d,vec3 axis,vec3 n,vec3 v,vec3 base,vec4 lobe){
   vec3 l=-normalize(d);
   float front=max(0.,dot(n,l));
   float radius=.046+.035/(.25+length(d));
   vec3 light=mix(vec3(1.,.76,.48),vec3(.91,.97,1.),smoothstep(.925,.99,dot(-l,axis)));
   return 4.7*light*(base*front+1.26*microfacet(n,l,v,lobe,radius));
 }
 uniform float shadowTexel;
 uniform sampler2D windowPane;
 ${probeGLSL}
        uniform vec4 windows[3];
        uniform int paneCount;
        // View-ray integration in the oblique frame of a lancet. The glass
        // projects the same pattern into the haze and onto receiving surfaces.
        vec3 aperture(vec3 p,vec2 facing,vec4 pane,float level){
          vec2 delta=(p.xz-pane.xy)/pane.w;
          float along=dot(facing,delta);
          float side=dot(vec2(facing.y,-facing.x),delta);
          return vec3((side+.63*along)/6.75,((p.y-level)/pane.w+.78*along-5.25)/7.4,along*.082-.5);
        }
        vec3 windowLight(vec3 surface,vec3 N,vec3 V,float depth,vec3 base,vec4 lobe){
          vec3 energy=vec3(0.);
          float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          for(int i=0;i<3;i++){
            if(i>=paneCount)break;
            vec4 pane=windows[i];
            vec2 face=vec2(sin(pane.z),cos(pane.z));
            vec3 origin=aperture(cameraPosition,face,pane,sillOffset[i]);
            vec3 end=aperture(surface,face,pane,sillOffset[i]);
            vec3 span=end-origin;
            vec3 inv=1./(span+vec3(.000001));
            vec3 a=(-.499-origin)*inv,b=(.499-origin)*inv;
            vec3 low=min(a,b),high=max(a,b);
            float start=max(0.,max(low.x,max(low.y,low.z)));
            float stop=min(1.,min(high.x,min(high.y,high.z)));
            // A broad cold penumbra is reflected into the room from the pane.
            vec3 toPane=vec3(pane.x,sillOffset[i]+5.25*pane.w,pane.y)-surface;
            float falloff=max(.0,1.-dot(toPane,toPane)/310.);
            float direct=max(.0,dot(N,normalize(toPane)));
            vec3 L=normalize(toPane);
            // A recessed window admits a broad reflected component and
            // a sharply directed key. Break both at opaque bulkheads.
            float facing=smoothstep(-.5,-.411,end.z);
            float cone=.21+.79*max(0.,dot(-L.xz,face));
            float through=1.;
            if(facing>.001 && falloff>.001 && wall(surface+N*.075,toPane+vec3(face.x,0.,face.y)*.52))through=.052;
            energy+=lowGlass[i]*falloff*falloff*through*facing*cone*
              (base*(.024+.493*direct)+microfacet(N,L,V,lobe,.25)*1.25);
            if(stop<=start)continue;
            if(i>0){vec3 dust=vec3(0.);
            for(int j=0;j<10;j++){
              float t=mix(start,stop,(float(j)+seed)*.1);
              vec3 q=origin+span*t;
              vec2 uv=q.xy+.5;
              float feather=smoothstep(0.,.13,min(uv.x,1.-uv.x));
              vec3 light=textureLod(windowPane,uv,3.5).rgb;
              dust+=light*light*feather*(.56-q.z)*portTransmission(uv,(q.z+.5)*12.);
            }
            float volume=(stop-start)*depth;
            float looking=max(0.,dot(V.xz,face));
            energy+=lowGlass[i]*dust*.0032*min(volume,11.)*(1.+looking);}
            if(stop>.9999){
              vec3 projected=textureLod(windowPane,end.xy+.5,2.75).rgb;
              float gate=portTransmission(end.xy+.5,12.*(end.z+.5));
              vec3 key=vec3(.61,.712,.83)+.37*projected;
              vec3 beam=normalize(vec3(face.x-.63*face.y,-.78,face.y+.63*face.x));
              float lit=max(0.,dot(N,-beam));
              vec3 mirror=microfacet(N,-beam,V,lobe,.089);
              float visibility=1.;
              if(i==0){
                vec3 uv=(shadowProjection*vec4(surface+N*.026,1.)).xyz;
                if(all(lessThan(abs(uv-.5),vec3(.5)))){
                  float occ=0.;
                  for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
                    float caster=unpackRGBAToDepth(texture2D(depthAtlas,uv.xy+vec2(float(j),float(k))*shadowTexel));
                    occ+=smoothstep(.00025,.0012,uv.z-caster);
                  }
                  visibility-=.96*occ/9.;
                }
              }
              float beamGain=gate*visibility*through*(.86-end.z);
              energy+=lowGlass[i]*key*beamGain*(base*(lit*1.48+.019)+mirror*2.53);
            }
          }
          return energy*vec3(.635,.81,1.);
        }

 // Fixtures illuminate stone, gear and skin with one falloff function.
 vec3 fixtureLight(vec3 point,vec3 N,vec3 V,vec3 base,vec4 lobe){
   vec3 local=vec3(0.);
   vec3 reflected=reflect(-V,N);
   for(int i=0;i<4;i++){
     vec4 origin=sources[i];
     if(origin.w<.01) continue;
     vec3 delta=origin.xyz-point;
     float r2=dot(delta,delta);
     float fade=max(0.,1.-r2/(origin.w*origin.w));
     if(fade<.001||wall(point+N*.07,delta))continue;
     vec3 L=normalize(delta);
     // Strip lights use their real long axis and a louvred reflector.
     // Pick the closest point on the emitter to the reflected ray.
     vec4 fixture=housings[i];
     vec3 axis=vec3(fixture.x,0.,fixture.y);
     float across=dot(axis,reflected);
     float along=(dot(reflected,delta)*across-dot(axis,delta))/max(.06,1.-across*across);
     vec3 centre=delta+axis*clamp(along,-fixture.z,fixture.z);
     float direct=max(0.,dot(N,L));
     float beam=1.;
     if(fixture.w>0.){
       float tilt=L.y;
       if(fixture.z>0.)tilt=normalize(delta-axis*dot(axis,delta)*.674).y;
       beam=.087+.913*smoothstep(fixture.w-.22,fixture.w+.201,tilt);
     }
     vec3 scatter=fade*fade*beam*radiance[i]/(1.35+r2);
     if(i==0 && keyActive && delta.y>.0){
       float cone=smoothstep(.44,.59,L.y);
       if(cone>.0){
         float blocked=1.-lampShadow(keyDepth,keyView,point+N*.022);
         scatter*=1.-cone*.93*blocked;
       }
     }
     float sourceWidth=(.23+.081*fixture.z)*inversesqrt(1.+r2);
     vec3 glossy=microfacet(N,normalize(centre),V,lobe,sourceWidth);
     local+=scatter*(base*(.022+1.294*direct)+glossy*2.79);
   }
   return local;
 }
 vec3 inShadow(vec3 lit,vec3 point,float actor,vec3 N,vec3 base,vec4 lobe) {
   if(sightMode<0)return actor==0.?lit:base*1.5;
   vec3 ray=point-cameraPosition;
   float reach=length(ray);
   vec2 space=point.xz/sizeXZ+.5;
    if(actor!=0.){
      lit+=fixtureLight(point,N,-normalize(ray),base,lobe);
      vec3 indirectDir;
      vec3 bounce=bounceAt(point,N,indirectDir);
      lit+=base*(.004+bounce*.214)*(.68+.32*dot(N,indirectDir));
    }
    vec2 current=texture2D(powerMap,space).rg;
    float energy=(current.r*255.-128.)/127.;
    #ifdef STATION
      if(energy<.08 && abs(N.y)<.91) {
        vec2 foot=space+N.xz*1.15/sizeXZ;
        energy=min(energy,(texture2D(powerMap,foot).r*255.-128.)/127.);
      }
    #endif
    float dawn=max(0.,energy),dusk=max(0.,-energy);
    float dark=clamp(texture2D(dimmer,space).r+current.g-energy*1.12,0.,1.);
    float pool=1.-smoothstep(3.4,7.5,point.y);
    lit*=1.+pool*(vec3(.85,.93,1.19)*dawn+vec3(.26,-.42,-.57)*dusk);
    // The lantern on each Drill throws a low, warm, radial key. Check
    // obstacles along that ray, leaving only indirect fill behind cover.
    if(dawn>.001&&pool>0.){
      lit+=pool*dawn*base*vec3(.122,.142,.157)*(.55+.45*N.y);
      for(int i=0;i<5;i++){
        if(drills[i].z<.01)continue;
        vec3 pos=vec3(drills[i].x,2.94,drills[i].y),delta=point-pos;
        float radius=length(delta);
        float shadow=1.;
        for(int j=1;j<=14;j++){
          vec3 at=pos+delta*(float(j)/15.);
          if(length(at.xz-pos.xz)>1.3 && texture2D(obstructions,at.xz/sizeXZ+.5).r*13.>at.y+.09){shadow=.06;break;}
        }
        float slats=.78+.22*cos(14.*(atan(delta.z,delta.x)-echoTime*.24));
        lit+=vec3(1.,.628,.346)*response(N,-normalize(delta),-normalize(ray),base,lobe)*dawn*pool*shadow*slats*drills[i].z*5.9/(1.+radius*radius*.017);
      }
    }
    vec3 air=vec3(0.);
    float swing=0.;
    vec3 incident=vec3(0.);
    vec3 direction=ray/max(.001,reach);
    // A pulse of light passes through a translucent sac and grazes nearby
    // ridges. Short reach leaves pockets between clutches for ambushes.
    for(int i=0;i<10;i++){
      vec4 sac=sacs[i];
      if(sac.w==0.)break;
      vec3 toward=sac.xyz-point;
      float rr=dot(toward,toward);
      if(rr>14.4)continue;
      float pulse=.5+.5*sin(echoTime*2.48-dot(sac.xyz,vec3(.82,1.22,-.58))+.61*sin(sac.x*1.73+sac.z*2.));
      float gain=sac.w*(.39+.61*pow(pulse,4.))*pow(1.-rr/14.4,2.)/(.38+rr);
      if(gain<.001 || wall(point+N*.018,toward))continue;
      vec3 lamp=normalize(toward);
      vec3 back=base*.24*max(0.,-dot(N,lamp));
      incident+=vec3(1.,.218,.048)*gain*(response(N,lamp,-direction,base,lobe)+back);
    }
    for(int i=0;i<2;i++){
      vec4 s=sparks[i];
      if(s.w<=0.)break;
      vec3 delta=point-s.xyz;
      float direct=falloff(delta,s.w);
      if(direct>0. && !wall(s.xyz,delta)){
        incident+=energyRGB[i]*direct*response(N,-normalize(delta),-direction,base,lobe);
      }
    }
    for(int i=0;i<6;++i){
      vec4 s=braziers[i];
      vec2 foot=strikePoint[i];
      float section=clamp(point.y/s.y,0.,1.);
      vec2 uv=point.xz-mix(foot,s.xz,section);
      float r2=dot(uv,uv);
      if(r2<18.&&point.y<s.y+.25){
        float radius=clamp(1.-point.y/s.y,0.,1.);
        // The gaps in the bronze cage cast six moving spokes across the floor.
        float angle=atan(uv.y,uv.x)+.18*distance(s.xz,foot);
        float bars=smoothstep(.04,.21,abs(sin(angle*3.)));
        float spread=max(.12,(1.-section)*(1.-section));
        float poolShape=1.-smoothstep(1.25,12.25,r2/spread);
        float visibility=i==0?lampShadow(pendantDepth,pendantView,point+N*.016):(wall(s.xyz,point-s.xyz)?0.:1.);
        float cone=(.025+.975*visibility)*s.w*poolShape*(.47+.53*bars)*smoothstep(0.,.26,radius);
        swing=max(swing,cone);
        vec3 delta=s.xyz-point;
        vec3 brdf=response(N,normalize(delta),-direction,base,lobe);
        float watts=44./(3.+dot(delta,delta));
        incident+=vec3(1.,.55,.231)*brdf*watts*cone;
      }
      // The sides of the cage and the light reflected off the floor
      // produce a softer, wider penumbra around the moving pool.
      vec3 sideRay=s.xyz-point;
      float falloff=max(0.,1.-dot(sideRay,sideRay)/132.);
      if(falloff>.0){
        vec3 soft=base*(.097+.514*max(0.,dot(N,normalize(sideRay))));
        soft+=vec3(.024,.021,.016)*lobe.rgb*pow(max(.0,dot(N,normalize(normalize(sideRay)-direction))),lobe.w*.40625);
        if(!wall(point+N*.049,sideRay))lit+=vec3(1.,.615,.333)*s.w*soft*falloff*falloff;
      }
      // Integrate a softened cone using the closest point of the eye ray
      // in the moving lamp's sheared frame. Stop at the first opaque surface.
      if(i==0)continue;
      vec2 lean=(s.xz-foot)/s.y;
      vec2 O=cameraPosition.xz-foot-lean*cameraPosition.y;
      vec2 D=direction.xz-lean*direction.y;
      float t=clamp(-dot(O,D)/max(dot(D,D),.01),0.,reach);
      vec2 nearRay=O+D*t;
      float y=cameraPosition.y+direction.y*t;
      float height=clamp(1.-y/s.y,0.,1.);
      float scatter=max(0.,1.-dot(nearRay,nearRay)/(.12+9.*height*height));
      air+=vec3(.062,.036,.014)*s.w*scatter*scatter*smoothstep(.04,.33,height)*
         (1.-smoothstep(.32,1.1,height))*smoothstep(0.,1.35,t)*smoothstep(-.25,2.,reach-t);
    }
    dark=max(0.,dark-swing)*(1.-smoothstep(4.-dusk*1.44,9.+dusk,point.y)*(.999-.055*dusk));
    float intensity=pow(1.-.9994*dark,1.65);

    if(sightMode==1){
      vec3 delta=point-lampOrigin;
      float beam=beamPower(delta,lampAxis);
      if(beam>.0001){
        float mask=lampShadow(handDepth,handView,point+N*.011);
        incident+=inspectionLight(delta,lampAxis,N,-direction,base,lobe)*beam*mask;
      }
    }
    for(int i=0;i<5;++i){
      if(i>=lightCount)break;
      vec3 source=carried[i],facing=heading[i];
      vec3 delta=point-source;
      float beam=beamPower(delta,facing);
      if(beam>.0001&&!wall(source,delta)){
        incident+=inspectionLight(delta,facing,N,-direction,base,lobe)*beam;
      }
    }
    vec3 panes=windowLight(point,N,-direction,reach,base,lobe);
    for(int i=0;i<4;i++){
      vec4 high=galleries[i];
      if(high.x>200.)break;
      vec3 q=shaftCoord(point,high);
      if(q.z<-.4||q.z>15.)continue;
      vec3 to=vec3(high.x,10.42,high.y)-point;
      float shape=shafts(q);
      vec3 L=normalize(to);
      vec3 silver=lobe.rgb*pow(1.-min(1.,abs(dot(N,direction))),3.)*max(0.,dot(L,N));
      float opening=max(0.,1.-dot(to,to)/244.);
      float diffusion=opening*opening;
      vec3 steel=highGlass[i]*vec3(.39,.645,.93)*galleryGain[i];
      if(shape>.0&&!wall(point,to)){
        panes+=steel*shape*(response(N,L,-direction,base,lobe)*.87+silver*.183);
      }
      panes+=steel*diffusion*(base*(.042+.411*max(0.,dot(L,N)))+.026*silver);
    }
    // Retain detail on the lit plane of pale plates and damp stone.
    // Airlocks, overhead work lights and glass above the creepline are
    // still powered. Keep their reflected light off the occupied deck.
    float crown=dusk*smoothstep(2.7,7.5,point.y);
    vec3 reflected=(lit+panes)*max(intensity,.53*crown)+incident;
    air*=mix(1.,.055,dark);
    vec3 result=reflected/(1.+.59*reflected)+air;
    result+=dark*(vec3(.00043,.00095,.0015)+vec3(.0022,.00031,.0001)*dusk)*(1.-smoothstep(.04,1.85,point.y));
    if(sightMode>=2){
      // Brood have close dark adaptation. An active travelling echo leaves
      // a short imprint. Geometry still occludes contacts at every distance.
      float value=dot(lit+base*.57,vec3(.24,.61,.15));
      vec3 detail=vec3(.22,.57,.59)*(.055+pow(max(.0,value),.72));
      float near=max(dark,.73*(1.-smoothstep(.002,.055,dot(result,vec3(.27,.64,.09)))))*(1.-smoothstep(4.,13.,reach));
      result=mix(result,max(detail,result),near*.78);
      if(sightMode==3){
        float age=mod(echoTime-reach*.051,3.85);
        float pulse=(1.-smoothstep(.03,2.66,age))*(1.-smoothstep(16.,25.,reach));
        float rim=exp(-age*14.);
        vec3 echo=detail+vec3(.12,.38,.4)*rim;
        if(actor>.5)echo=vec3(.98,.21,.026)*(.38+value+rim);
        result=mix(result,echo,pulse*.83);
      }
    }
    // Scatter still reaches the eye in front of a dark surface. Keeping
    // it independent of surface light prevents black silhouettes at range.
    float haze=1.-exp(-reach*reach*.00092);
    vec3 fog=mix(vec3(.043,.059,.077),vec3(.058,.036,.031),smoothstep(26.,60.,point.x));
    // Extinction has no luminous floor. Only scatter from a real
    // source can expose the silhouette of a player at the end of an aisle.
    if(actor!=0.)result*=1.-.66*haze;
    result+=fog*haze*.021*intensity;
    return result;
 }
`
export function actorSight(shader, enemy, tint = 'vec3(1.)') {
  Object.assign(shader.uniforms, vision)
  shader.vertexShader =
    'varying vec3 shadePosition;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    shadePosition=(modelMatrix*vec4(transformed,1.)).xyz;
    #include <project_vertex>
 `,
    )
  shader.fragmentShader =
    'varying vec3 shadePosition;\n' +
    shader.fragmentShader.replace('#include <packing>', '#include <packing>\n' + sightGLSL).replace(
      '#include <opaque_fragment>',
      `
    outgoingLight=inShadow(outgoingLight,shadePosition,${enemy ? '1.' : '-1.'},inverseTransformDirection(normal,viewMatrix),diffuseColor.rgb,surfaceLobe(roughnessFactor,metalnessFactor,${tint}));
    #include <opaque_fragment>
 `,
    )
}
export function applyVision(uniforms) {
  for (const name of [
    'sources',
    'radiance',
    'housings',
    'keyView',
    'keyActive',
    'keyDepth',
    'handDepth',
    'pendantDepth',
    'handView',
    'pendantView',
    'windowPane',
    'windows',
    'lowGlass',
    'highGlass',
    'paneCount',
    'sillOffset',
    'illumination',
    'shadowProjection',
    'shadowTexel',
    'depthAtlas',
  ])
    vision[name] = uniforms[name]
  Object.assign(uniforms, vision)
}
