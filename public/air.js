import { vaporGLSL } from './atmosphere.js'
import { shaftGLSL } from './gallery.js'
// Integrate scattering up to the first opaque fragment. The same moving
// cages, cast shadows and window apertures illuminate the air and the stone.
import { flashGLSL } from './vision.js'
import * as T from '/three/build/three.module.min.js'
const vertexShader = 'varying vec2 p; void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}'
function mist() {
  const n = 32
  const bytes = new Uint8Array(n * n * n)
  let seed = 548
  for (let i = 0; i < bytes.length; i++) bytes[i] = (seed = (seed * 16807) % 2147483647) >>> 23
  const tex = new T.Data3DTexture(bytes, n, n, n)
  tex.format = T.RedFormat
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = tex.wrapR = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}
export class Air {
  constructor(sceneLight, depth, software) {
    this.volume = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
    this.blur = this.volume.clone()
    this.software = software
    const uniforms = (this.uniforms = {
      ...sceneLight.uniforms,
      depth: { value: depth },
      volume: { value: this.volume.texture },
      origin: { value: new T.Vector3() },
      viewToWorld: { value: new T.Matrix4() },
      dustMap: { value: mist() },
      stepSize: { value: new T.Vector2() },
    })
    const material = (fragmentShader, extra = {}) =>
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        ...extra,
      })
    this.march = material(`
    #include <packing>
    varying vec2 p;
    uniform sampler2D dimmer,depth,windowPane,pendantDepth,depthAtlas,powerMap;
    uniform highp sampler3D dustMap;
    uniform vec3 origin;
    uniform mat4 viewToWorld,pendantView,shadowProjection;
    uniform int paneCount,lightCount;
    uniform vec4 windows[3],braziers[6];
    uniform vec2 strikePoint[6],sizeXZ;
    uniform vec3 carried[5],heading[5];
    uniform vec4 sources[4],housings[4];
    uniform sampler2D keyDepth;
    uniform mat4 keyView;
    uniform bool keyActive;
    uniform int sightMode;
    uniform mat4 handView;
    uniform sampler2D handDepth;
    uniform vec3 radiance[4];
    uniform float echoTime;
    float visible(vec3 point,mat4 view,sampler2D atlas){
      vec4 q=view*vec4(point,1.);
      if(q.w<=0.)return 0.;
      vec3 uv=q.xyz/q.w;
      if(any(greaterThan(abs(uv-.5),vec3(.5))))return 0.;
      return step(uv.z-.00016,unpackRGBAToDepth(textureLod(atlas,uv.xy,0.)));
    }
    ${flashGLSL}
    ${shaftGLSL}
    ${vaporGLSL}
    uniform float solar;
    vec3 glass(vec3 point,vec3 ray){
      if(paneCount<1)return vec3(0.);
      vec4 pane=windows[0];
      vec2 face=vec2(sin(pane.z),cos(pane.z));
      vec2 delta=(point.xz-pane.xy)/pane.w;
      float x=dot(delta,face);
      vec2 uv=vec2((dot(delta,vec2(face.y,-face.x))+.63*x)/6.75,((point.y-sillOffset[0])/pane.w+.78*x-5.25)/7.4)+.5;
      if(x<0.||x>12.||any(greaterThan(abs(uv-.5),vec2(.5))))return vec3(0.);
      vec3 mask=textureLod(windowPane,uv,2.4).rgb;
      vec3 beam=normalize(vec3(face.x-.63*face.y,-.78,face.y+.63*face.x));
      float phase=.58+1.5*pow(max(0.,dot(-ray,beam)),4.);
      float gate=portTransmission(uv,x)*visible(point,shadowProjection,depthAtlas);
      return lowGlass[0]*(.38+mask*.71)*vec3(.009,.017,.026)*phase*gate*(1.-x*.079);
    }
    vec3 torch(vec3 point){
      vec4 s=braziers[0];
      float h=s.y-point.y;
      if(h<0.||h>s.y)return vec3(0.);
      vec2 v=point.xz-mix(s.xz,strikePoint[0],h/s.y);
      float radius=.08+h*3.4/s.y;
      float rr=dot(v,v)/(radius*radius);
      if(rr>1.)return vec3(0.);
      float ribs=smoothstep(.045,.24,abs(sin(3.*atan(v.y,v.x)+.54*distance(s.xz,strikePoint[0]))));
      return vec3(.103,.051,.017)*s.w*visible(point,pendantView,pendantDepth)*(.29+.71*ribs)*(1.-smoothstep(.04,.97,rr))/(1.+h*h*.43);
    }
    void main(){
      vec4 endPoint=viewToWorld*vec4(p*2.-1.,texture2D(depth,p).r*2.-1.,1.);
      vec3 path=endPoint.xyz/endPoint.w-origin;
      vec3 ray=normalize(path);
      float lengthM=min(length(path),30.);
      vec3 cloud=vec3(0.);
      vec3 hash=fract(gl_FragCoord.xyx*vec3(.1031,.103,.0973));
      hash+=dot(hash,hash.yzx+33.33);
      float jitter=fract((hash.x+hash.y)*hash.z);
      const int steps=${software ? 13 : 25};
      float stepM=lengthM/float(steps);
      for(int j=0;j<steps;j++){
        float t=(float(j)+fract(jitter+float(j)*.381966))*stepM;
        vec3 at=origin+ray*t;
        if(at.y>12.8)break;
        vec3 field=at*vec3(.013,.024,.013)+echoTime*vec3(.003,-.0009,.0016);
        float mist=texture(dustMap,field).r*.73+texture(dustMap,field*3.73-field.yzx).r*.27;
        float density=.18+smoothstep(.24,.81,mist)*1.47;
        vec2 fieldPower=textureLod(powerMap,at.xz/sizeXZ+.5,0.).rg;
        float eclipse=1.-.84*max(fieldPower.g,1.-smoothstep(.04,.53,fieldPower.r));
        float shadow=clamp(textureLod(dimmer,at.xz/sizeXZ+.5,0.).r+fieldPower.g-(fieldPower.r-.502)*2.24,0.,1.);
        vec3 incoming=glass(at,ray)*eclipse*(1.-shadow)+torch(at);
        float dusk=max(0.,1.-fieldPower.r*1.993);
        if(dusk>.03){
          // Spore banks hug the floor. Only the flashlight scatters strongly.
          float bed=exp(-max(.0,at.y)*1.34);
          float rim=smoothstep(1.7,5.,at.y);
          incoming+=vec3(.0016,.0036,.009)*dusk*rim*mist;

          incoming+=vec3(.0041,.00113,.0038)*dusk*bed*smoothstep(.31,.79,mist);
        }
        if(sightMode==1){
          vec3 d=at-lampOrigin;
          float cone=beamPower(d,lampAxis);
          if(cone>.0001){
            float scatter=visible(at,handView,handDepth)*cone*(.0023+.007*dusk);
            incoming+=vec3(.87,.947,1.)*scatter;
          }
        }
        float room=1.-smoothstep(5.6,12.2,length(at.xz*vec2(.83,1.)));
        float high=smoothstep(2.8,7.4,at.y);
        float clear=eclipse*(1.-shadow*(1.-high));
        // Cold maintenance lights have narrow downward beams. Only integrate
        // inside their footprints, in the same power field as the surfaces.
        for(int i=0;i<4;i++){
          vec4 lamp=sources[i];
          if(lamp.w<=0.)break;
          vec3 q=lamp.xyz-at;
          if(q.y<=0.)continue;
          vec4 slot=housings[i];
          if(slot.w==0. && radiance[i].b<=radiance[i].r)continue;
          q.xz-=slot.xy*clamp(dot(q.xz,slot.xy),-slot.z,slot.z);
          float area=.196+(slot.w>0.?.194:.131)*q.y*q.y;
          float radius=dot(q.xz,q.xz)/area;
          if(radius>=1.)continue;
          float focus=(1.-smoothstep(.03,1.,radius))/(1.+q.y*q.y*.83);
          float mask=(i==0&&keyActive)?visible(at,keyView,keyDepth):1.;
          float mu=dot(ray,normalize(q));
          float phase=.86/pow(1.14-.72*mu,1.5);
                    float gain=mix(.00296,.0087,smoothstep(5.,19.,length(radiance[i])));
          incoming+=radiance[i]*clear*focus*mask*phase*gain;
        }
        for(int i=0;i<4;i++){
          vec4 source=galleries[i];
          if(source.x>200.)break;
          vec3 q=shaftCoord(at,source);
          float shaft=shafts(q)*galleryGain[i];
          vec3 travel=vec3(source.x,10.42,source.y)-at;
          float skirt=max(.0,1.-dot(travel,travel)*.0067);
          incoming+=highGlass[i]*vec3(.0016,.0027,.0034)*clear*skirt*skirt*galleryGain[i];
          if(shaft>.001 && !wall(at,travel)){
            float mullion=.25+.75*smoothstep(.04,.19,abs(sin(4.34*q.x)));
            incoming+=highGlass[i]*vec3(.0075,.011,.015)*clear*shaft*mullion*(1.-q.z*.042);
          }
        }
        // Cryogenic condensate collects in rolling sheets below ankle height.
        if(at.y<1.47&&abs(at.z+32.5)<14.){
          float cold=1.-smoothstep(5.,13.3,length((at.xz+vec2(6.25,32.5))*vec2(.74,1.)));
          if(cold>.01){
            vec3 bank=at*vec3(.021,.078,.028)+echoTime*vec3(.008,.002,-.0038);
            float detail=suspended(bank);
            float sheet=1.-smoothstep(.03,.39+.91*detail,at.y);
            float front=smoothstep(.31,.764,detail)*sheet*cold;
            incoming+=front*clear*vec3(.013,.043,.057);
            density+=front*2.6;
          }
        }
        if(room>.0){
          vec3 d=at-vec3(0.,7.84,0.);
          float near=exp(-.057*dot(d,d));
          float veil=exp(-at.y*.71)*(.04+.96*smoothstep(.2,.76,mist));
          incoming+=vec3(.027,.0019,.00036)*near*solar*clear;
          incoming+=vec3(.006,.008,.011)*room*clear*veil;
          incoming+=vec3(.017,.0012,.0003)*room*clear*solar*exp(-.13*dot(d.xz,d.xz));
          float leak=abs(length(d.xz)-5.283);
          if(leak<1.96&&at.y<1.73){
            vec3 flow=at*vec3(.063,.101,.063)-echoTime*vec3(.017,.036,.005);
            float steam=texture(dustMap,flow).r*.72+texture(dustMap,flow*2.45+field.zxy).r*.28;
            float curl=exp(-leak*leak-2.41*at.y)*smoothstep(.31,.72,steam);
            incoming+=vec3(.044,.082,.108)*clear*solar*curl;
          }
        }
        for(int i=0;i<2;i++){
          vec4 s=sparks[i];
          if(s.w<=0.)break;
          vec3 delta=at-s.xyz;
          float direct=falloff(delta,s.w);
          if(direct>0. && !wall(s.xyz,delta))incoming+=energyRGB[i]*direct*.0018;
        }
        for(int i=0;i<5;i++){
          if(i>=lightCount)break;
          vec3 d=at-carried[i];
          float beam=beamPower(d,heading[i]);
          if(beam<.001||wall(carried[i],d))continue;
          float phase=1.+.52*pow(max(0.,dot(-ray,heading[i])),7.);
          incoming+=vec3(.022,.025,.027)*beam*phase*(1.+.67*dusk);
        }
        cloud+=incoming*density*stepM*exp(-t*.026);
      }
      cloud+=plume(ray,lengthM,jitter);
      gl_FragColor=vec4(sqrt(max(cloud,vec3(0.))),lengthM/30.);
    }
  `)
    this.scatter = material(`
    varying vec2 p; uniform sampler2D volume; uniform vec2 stepSize;
    void main(){
      vec4 centre=texture2D(volume,p);
      vec3 c=centre.rgb;
      float total=1.;
      for(int j=-3;j<=3;j++){
        if(j==0)continue;
        vec4 v=texture2D(volume,p+float(j)*stepSize);
        float w=exp(-float(j*j)*.198-abs(centre.a-v.a)*43.);
        c+=v.rgb*w;
        total+=w;
      }
      gl_FragColor=vec4(c/total,centre.a);
    }`)
    this.composite = material(
      `
    varying vec2 p; uniform sampler2D volume; uniform vec2 stepSize;
    vec3 haze(vec2 uv){vec3 c=texture2D(volume,uv).rgb;return c*c;}
    void main(){
      vec3 fog=haze(p);
      gl_FragColor=vec4(fog,1.);
      #include <colorspace_fragment>
    }`,
      { transparent: true, blending: T.AdditiveBlending },
    )
  }
  draw(renderer, quad, ortho, cam, target) {
    const w = Math.ceil(target.width / (this.software ? 4 : 3)),
      h = Math.ceil(target.height / (this.software ? 4 : 3))
    this.volume.setSize(w, h)
    this.uniforms.origin.value.copy(cam.position)
    this.uniforms.viewToWorld.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse)
    this.blur.setSize(w, h)
    renderer.setRenderTarget(this.volume)
    quad.material = this.march
    renderer.render(quad, ortho)
    // Separable filtering removes the ray integration noise before enlargement.
    quad.material = this.scatter
    for (const horizontal of [true, false]) {
      this.uniforms.stepSize.value.set(horizontal ? 1.07 / w : 0, horizontal ? 0 : 1.07 / h)
      this.uniforms.volume.value = horizontal ? this.volume.texture : this.blur.texture
      renderer.setRenderTarget(horizontal ? this.blur : this.volume)
      renderer.render(quad, ortho)
    }
    this.uniforms.volume.value = this.volume.texture
    renderer.setRenderTarget(target)
    quad.material = this.composite
    renderer.render(quad, ortho)
  }
  dispose() {
    this.volume.dispose()
    this.uniforms.dustMap.value.dispose()
    this.blur.dispose()
    this.scatter.dispose()
    this.march.dispose()
    this.composite.dispose()
  }
}
