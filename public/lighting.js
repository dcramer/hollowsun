import { tissueGLSL } from './tissue.js'
import { probeVolume } from './probes.js'
import { ink } from './fabrication.js'
import { enamel } from './enamel.js'
import { waterGLSL } from './water.js'
import { textureAsset } from './assets.js'
import { applyVision, bakeShade, sightGLSL } from './vision.js'
import { blocked } from './world.js'
import { charge } from './scouting.js'
import * as T from '/three/build/three.module.min.js'

// Bake pools of light and contact shadows in world coordinates. The reflection
// atlas holds the luminous fixtures, sampled along a reflected view ray.
const maintenance = textureAsset('maintenance')
maintenance.colorSpace = T.SRGBColorSpace
maintenance.anisotropy = 8
const tendons = textureAsset('sinew')
tendons.wrapS = tendons.wrapT = T.RepeatWrapping
tendons.anisotropy = 4

export function lighting(map, tex, sun) {
  const { w, d } = map
  bakeShade(map)
  const width = 1024,
    height = 576
  const canvas = () => {
    const el = document.createElement('canvas')
    el.width = width
    el.height = height
    const c = el.getContext('2d')
    c.translate(width / 2, height / 2)
    c.scale(width / (2 * w), height / (2 * d))
    return c
  }
  const lights = [],
    fixtures = canvas()
  function wash(c, x, z, color, a, b, strength) {
    c.save()
    c.translate(x, z)
    c.scale(a, b)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.globalAlpha = strength
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  fixtures.globalCompositeOperation = 'lighter'
  function pool(x, z, color, a, b, gain = 1, y = 5.3, nx = 0, nz = 0) {
    lights.push({ x, y, z, rgb: new T.Color(color), a, b, gain, nx, nz })
    wash(fixtures, x, z, color, a * 0.26, b * 0.26, gain * 0.82)
  }
  function finishBake() {
    const { bytes, cols, rows, depth } = probeVolume(map, lights)
    const grid = new T.Data3DTexture(bytes, cols, rows, depth)
    grid.magFilter = grid.minFilter = T.LinearFilter
    grid.needsUpdate = true
    uniforms.illumination.value = grid
    uniforms.reflections.value.needsUpdate = true
  }
  let prepared = false
  const atlas = (c) => {
    const t = new T.CanvasTexture(c.canvas)
    t.flipY = false
    return t
  }
  // Two depth cameras track the most important moving sources. The light
  // maps are shared with the stone shader so a moving body cuts the beam.
  function projector(color, range, angle) {
    const spot = new T.SpotLight(color, 0, range, angle, 0.38, 2)
    spot.castShadow = true
    spot.shadow.mapSize.set(
      sun.shadow.mapSize.x > 1000 ? 1024 : 512,
      sun.shadow.mapSize.x > 1000 ? 1024 : 512,
    )
    spot.shadow.bias = -0.00035
    spot.shadow.normalBias = 0.018
    spot.shadow.camera.near = 0.16
    return spot
  }
  const hand = projector(0xffedd2, 19, 0.52)
  hand.shadow.camera.near = 0.085
  const overhead = projector(0xffa157, 10, 0.82)
  const key = projector(0xeffaff, 20, 1.123)
  function illuminate(scene, cam, comm) {
    if (!hand.parent) scene.add(hand, hand.target, overhead, overhead.target, key, key.target)
    const active = !comm && uniforms.sightMode.value === 1
    hand.shadow.autoUpdate = active
    hand.intensity = 0
    hand.position.copy(uniforms.lampOrigin.value)
    hand.target.position.copy(hand.position).add(uniforms.lampAxis.value)
    const pole = uniforms.braziers.value[0],
      ground = uniforms.strikePoint.value[0]
    overhead.position.set(pole.x, pole.y - 0.13, pole.z)
    overhead.target.position.set(ground.x, 0, ground.y)
    overhead.intensity = 0
    overhead.shadow.autoUpdate = !comm && overhead.position.distanceToSquared(cam.position) < 640
    // The most influential fixed downlight casts a real silhouette of each
    // skinned body. Other nearby fittings retain their own unshadowed fill.
    const lead = uniforms.sources.value[0]
    key.shadow.autoUpdate = !comm && lead.y > 3.8 && lead.w > 0 && key.shadow.mapSize.x > 512
    uniforms.keyActive.value = key.shadow.autoUpdate
    if (key.shadow.autoUpdate) {
      key.position.set(lead.x, lead.y - 0.084, lead.z)
      key.target.position.set(lead.x, 0, lead.z - 0.001)
    }
  }
  const panes = [],
    high = []
  const keyDirection = new T.Vector3()
  // Mount the orthographic shadow camera just inside the selected opening.
  // It faces down the shaft instead of shining through the roof.
  function focus(pane) {
    sun.shadow.autoUpdate = !!pane
    if (!pane) return
    const dx = Math.sin(pane.turn),
      dz = Math.cos(pane.turn)
    sun.position.set(pane.x + dx * 0.37, pane.y + 5.25 * pane.scale, pane.z + dz * 0.37)
    keyDirection.set(dx - dz * 0.63, -0.78, dz + dx * 0.63)
    sun.target.position.copy(sun.position).add(keyDirection)
  }
  const uniforms = {
    solar: { value: 1 },
    waves: { value: Array.from({ length: 8 }, () => new T.Vector4(0, 0, -10, 0)) },
    tendons: { value: tendons },
    windows: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4()] },
    lowGlass: { value: Array.from({ length: 3 }, () => new T.Color()) },
    highGlass: { value: Array.from({ length: 4 }, () => new T.Color()) },
    paneCount: { value: 0 },
    sillOffset: { value: new Float32Array(3) },
    handView: { value: hand.shadow.matrix },
    pendantView: { value: overhead.shadow.matrix },
    keyView: { value: key.shadow.matrix },
    keyActive: { value: false },
    keyDepth: {
      get value() {
        return key.shadow.map?.texture || null
      },
    },
    handDepth: {
      get value() {
        return hand.shadow.map?.texture || null
      },
    },
    pendantDepth: {
      get value() {
        return overhead.shadow.map?.texture || null
      },
    },
    sources: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)) },
    radiance: { value: Array.from({ length: 4 }, () => new T.Color()) },
    housings: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    shadowProjection: { value: sun.shadow.matrix },
    depthAtlas: {
      get value() {
        return sun.shadow.map?.texture || null
      },
    },
    shadowTexel: { value: 1 / sun.shadow.mapSize.x },
    time: { value: 0 },
    vault: { value: tex.vault },
    windowPane: { value: tex.tracery },
    illumination: { value: null },
    reflections: { value: atlas(fixtures) },
    bounds: { value: new T.Vector2(w * 2, d * 2) },
    deck: { value: tex.deck },
    panel: { value: tex.wall },
    surfaceWear: { value: enamel },
    maintenance: { value: maintenance },
    ink: { value: ink },
  }
  // A single material family shares scuffed metal detail, area light reflections
  // and height-based haze. The unlit parts pass through a separate glow pass.
  applyVision(uniforms)
  // World-mounted strip lights and wall signs use the same power
  // field as the deck. A small battery keeps evacuation signage legible.
  const fixturesBySource = new Map()
  function wire(group) {
    group.traverse((mesh) => {
      const src = mesh.material
      if (!src?.isMeshBasicMaterial || src.transparent) return
      if (!fixturesBySource.has(src)) {
        const m = src.clone()
        m.onBeforeCompile = (shader) => {
          const fields = 'varying vec2 powerUV;\n'
          shader.uniforms.gridPower = uniforms.powerMap
          shader.uniforms.gridSize = uniforms.bounds
          shader.vertexShader =
            fields +
            'uniform vec2 gridSize;\n' +
            shader.vertexShader.replace(
              '#include <project_vertex>',
              `
            powerUV=(modelMatrix*vec4(transformed,1.)).xz/gridSize+.5;
            #include <project_vertex>`,
            )
          shader.fragmentShader =
            fields +
            'uniform sampler2D gridPower;\n' +
            shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
            vec2 power=texture2D(gridPower,powerUV).rg;
            float supply=clamp((power.r*255.-128.)/127.,-1.,1.);
            float failure=smoothstep(.09,.76,power.g-supply);
            outgoingLight*=mix(1.+.24*max(supply,0.),${src.map ? '.18' : '.009'},failure);
            #include <opaque_fragment>`,
            )
        }
        fixturesBySource.set(src, m)
      }
      mesh.material = fixturesBySource.get(src)
    })
  }
  function material(mode) {
    return new T.ShaderMaterial({
      uniforms,
      vertexColors: mode === 'metal' || mode === 'hardware',
      defines: { [mode.toUpperCase()]: 1, STATION: 1 },
      vertexShader: `
        varying vec3 world, norm, pigment;
        varying vec2 detail;
        #ifdef HARDWARE
          varying vec3 localPoint;
          varying float part,coat;
        #endif
        #ifdef HARDWARE
          attribute float finish;
        #endif
        void main(){
          vec4 point=modelMatrix*vec4(position,1.);
          world=point.xyz;
          norm=(vec4(normalMatrix*normal,0.)*viewMatrix).xyz;
          detail=uv;
          pigment=vec3(1.);
          #if defined(METAL) || defined(HARDWARE)
            pigment=color;
          #endif
          #ifdef HARDWARE
            part=finish;
            coat=fract(dot(modelMatrix[3].xz,vec2(.314,.437)));
            localPoint=position;
          #endif
          gl_Position=projectionMatrix*viewMatrix*point;
        }`,
      fragmentShader: `
        #include <packing>
        ${sightGLSL}
        ${tissueGLSL}

        uniform sampler2D reflections,deck,panel,vault,surfaceWear,ink;
 uniform float time;
 #ifdef FLOOR
 ${waterGLSL}
 #endif
        #ifdef HARDWARE
          uniform sampler2D maintenance;
        #endif
        uniform vec2 bounds;
        varying vec3 world, norm, pigment;
        varying vec2 detail;
        #ifdef HARDWARE
          varying vec3 localPoint;
          varying float part,coat;
        #endif
        void main(){
          vec3 N=normalize(norm);
          vec3 V=cameraPosition-world;
          float depth=length(V);
          bool overhead=cameraPosition.y>60.;
          V/=depth;
          vec2 coord=world.xz/bounds+.5;
          vec3 indirectDir;
          vec3 light=bounceAt(world,N,indirectDir);
          vec3 lamp=sqrt(light);
          vec3 surf;
          vec3 spec=vec3(0.);
          float edge=pow(1.-abs(dot(N,V)),3.);
          #ifdef FLOOR
            vec2 uv=world.zx*.217;
            vec3 base=texture2D(deck,uv).rgb;
            vec3 low=texture2D(deck,uv*.29,2.).rgb;
            vec3 stains=texture2D(surfaceWear,uv*.92).rgb;
            vec3 grit=texture2D(surfaceWear,uv*4.68).rgb;
            float wet=smoothstep(.47,.67,stains.b*.76+grit.r*.24);
            base*=vec3(.8,.904,1.02)*(.54+.82*grit.r)*(1.-wet*.29);
            vec2 bump=vec2(texture2D(deck,uv+vec2(.002,0.)).r,texture2D(deck,uv+vec2(0.,.002)).r)-texture2D(deck,uv).r;
            float north=1.-smoothstep(-.26,-.18,world.z/bounds.y);
            vec2 currents=sin(world.xz*vec2(2.,4.)+time)+sin(world.zx*vec2(9.,6.)-time*1.7);
            vec2 distortion=(bump*2.6+low.rg*.5)+currents*.083*north;
            vec2 bounce=V.xz/max(V.y,.08);
            
            // Project each visible window into the broken reflection on this slab.
            for(int i=0;i<3;i++){
              if(i>=paneCount)break;
              vec4 pane=windows[i];
              vec2 face=vec2(sin(pane.z),cos(pane.z));
              float denom=dot(V.xz,face);
              if(denom<.001)continue;
              float travel=dot(world.xz-pane.xy,face)/denom;
            vec2 off=world.xz-V.xz*travel-pane.xy;
            vec2 reflected=vec2(dot(off,vec2(face.y,-face.x)),V.y*travel);
            reflected+=distortion*1.1;
            reflected.y-=sillOffset[i];
            vec2 paneUV=(reflected/pane.w-vec2(0.,5.25))/vec2(6.75,7.4)+.5;
            if(travel>0.&&travel<15.&&abs(paneUV.x-.5)<.5&&abs(paneUV.y-.5)<.5){
              vec2 sky=vec2(.5+.492*dot(-V.xz,vec2(.7071,-.7071)),.512+V.y*.48);
              spec+=lowGlass[i]*texture2D(windowPane,sky+distortion*.024,2.).rgb*(.18+.31*wet)*(.17+edge);
              }
            }
            vec3 glare=texture2D(reflections,coord+(distortion-bounce*1.2)/bounds,1.85).rgb;
            float tilt=clamp(bump.x*3.+bump.y*2.+.79,.34,1.71);
            spec+=glare*glare*(.07+edge*.57)*(.18+wet*.71);
            spec+=light*(.046+.19*wet)*edge*(.44+tilt*.57);
            surf=base*(vec3(.004,.006,.01)+light*.51)*(.91+low*1.27)*tilt;
            spec*=smoothstep(.0,.082,base.r)*(.37+.81*wet);
            spec+=north*light*(vec3(.008,.023,.035)*(.68+currents.x*.094)+vec3(.066,.099,.12)*edge);

            if(overhead){surf=base*.67;spec=light*.04;}
          #else
            vec2 wearUV=detail;
            #ifdef HARDWARE
              vec3 axis=abs(cross(dFdx(localPoint),dFdy(localPoint)));
              wearUV=(axis.z>max(axis.x,axis.y)?localPoint.xy:(axis.x>axis.y?localPoint.zy:localPoint.xz))*.73;
            #endif
            vec3 weather=texture2D(surfaceWear,wearUV*1.34).rgb;
            vec3 rough=texture2D(surfaceWear,wearUV*6.04).rgb;
            vec3 grain=texture2D(deck,wearUV*1.53).rgb;
            vec3 base=texture2D(panel,detail*.91).rgb;
            float up=clamp(dot(N,indirectDir),-1.,1.)*.5+.5;
            float down=smoothstep(-.2,1.65,world.y);
            float side=.18+.82*up;
            vec3 key=vec3(.003,.004,.006)+light*.64;
            key*=1.-.53*smoothstep(3.,10.,world.y);
            #ifdef PRINT
              vec4 glyph=texture2D(ink,detail);
              if(glyph.a<.44)discard;
              base=glyph.rgb*(.61+.42*rough.g);
            #elif defined(HARDWARE)
              float layer=floor(part+.5);
              vec2 tile=vec2(mod(layer-1.,2.),1.-floor((layer-1.)*.5));
              vec3 skin=texture2D(maintenance,.5*(tile+clamp(detail,.012,.988))).rgb;
              vec3 backing=texture2D(vault,wearUV*.66).rgb;
              // Only the enamel changes between lots. Keep raw fasteners,
              // exposed metal and the stamped safety stripes intact.
              if(layer==3.) {
                float paint=smoothstep(.018,.116,skin.r-skin.b);
                vec3 dye=coat<.19?vec3(.38,.53,.64):coat<.43?vec3(.97,.412,.045):vec3(.885,.119,.036);
                skin=mix(skin,dye*skin.r,paint*.94);
              }
              if(layer==1.) skin*=mix(vec3(.57,.705,.81),vec3(1.07,1.05,1.),coat);
              if(layer==5.) skin=backing*1.64;
              if(layer==0.) skin=vec3(.66)+grain*.91;
              if(layer==6.) skin=world.z<-18.?vec3(.045,.41,.63):world.z>18.?vec3(.42,.621,.146):vec3(.949,.202,.028);
              base=pigment*skin*(.63+.53*rough.r+.34*weather.g);
              spec=lamp*edge*(.001+.024*grain.r);
            #elif defined(METAL)
              base=pigment*(.49+grain*1.14+base*.51)*(.43+.54*weather.b+.56*rough.g);
              spec=(.0003+.007*edge+grain.r*.017)*lamp;
            #else
              #ifdef RELIEF
              vec3 effigy=texture2D(vault,detail).rgb;
              base=effigy*(.96+texture2D(panel,detail*2.03).rgb*1.21);
              #else
              base*=vec3(.395,.487,.551)*(.51+grain*1.34)*(.79+.4*weather.b);
              #endif
              spec=grain*edge*.099*lamp;
            #endif
            float tarnish=smoothstep(.1,.44,weather.b+.24*rough.r);
            float grind=smoothstep(.7,.96,weather.r+.17*rough.r);
            base*=mix(.36,1.,tarnish);
            base=mix(base,vec3(.18,.193,.201),grind*.59);
            base*=.57+.43*smoothstep(.0,.43,world.y+weather.b*.18);
            float fire=max(lamp.r-lamp.b,.0);
            key+=fire*vec3(1.2,.29,.025)*exp(-abs(world.y-.48));
            surf=base*side*key*(.41+down*.84);
            if(overhead){surf=base*.8;spec=vec3(0.);}
          #endif
          // Plate seams catch raking light. Water makes a tighter reflection.
          float h=dot(base,vec3(.31,.54,.15));
          #ifdef FLOOR
          vec4 lobe=mix(vec4(.54,.67,.76,26.),vec4(1.42,1.57,1.65,77.),wet);
          N=reliefNormal(world,N,h+.043*stains.g,.009);
          #else
          vec4 lobe=mix(vec4(.41,.49,.53,28.),vec4(.9,1.,1.21,62.),weather.r);
          N=reliefNormal(world,N,h+.04*weather.g,.006);
          #endif
          vec3 vein=vec3(0.);
          if(!overhead && world.y<8.) {
            float sap=tissueAt(world,normalize(norm));
            if(sap>.001) {
              vec4 skin=membrane(world,normalize(norm),sap,base,N,lobe);
              surf=mix(surf,base*(light*.63+.013),skin.a);
              spec*=1.-skin.a;
              vein=skin.rgb;
            }
          }
          vec3 rgb=surf+spec;
          if(!overhead){
            rgb+=fixtureLight(world,N,V,base,lobe);
            float veil=1.-exp(-depth*depth*.00064);
            vec3 mist=mix(vec3(.104,.133,.151),vec3(.09,.061,.052),smoothstep(27.,57.,world.x));
            float frost=1.-smoothstep(-.28,-.176,world.z/bounds.y);
            float grove=smoothstep(.17,.29,world.z/bounds.y);
            mist=mix(mist,vec3(.099,.162,.19),frost);
            mist=mix(mist,vec3(.171,.105,.065),grove);
            float high=smoothstep(4.9,12.,world.y);
            // Distant unlit architecture must not silhouette a player just
            // because fog was added between the camera and a dark wall.
            mist*=(1.-.61*high)*(.014+.36*light);
            rgb=mix(rgb*(1.-.55*high),mist+light*.032,veil);
            rgb=mix(rgb,mist,exp(-max(0.,world.y)*1.2)*min(1.,depth*.063)*(.22+.19*frost+.13*grove));
          }
          vec3 result=inShadow(rgb,world,0.,N,base,lobe)+vein;
          #ifdef FLOOR
            if(!overhead && world.y<.06){
              vec2 grid=world.xz/sizeXZ+.5;
              vec2 control=texture2D(powerMap,grid).rg;
              float cover=clamp(texture2D(dimmer,grid).r+control.g-(control.r-.502)*2.24,0.,1.);
              result+=surfaceLight(world,V,bump,edge,wet)*(1.-cover)*(1.-cover);
            }
          #endif
          gl_FragColor=vec4(result,1.);
          #include <colorspace_fragment>
        }`,
    })
  }
  // The four nearest fixtures feed the same GLSL on the world and actors.
  // Adding Three point lights here would illuminate the actors twice.
  const strips = [],
    flares = [],
    live = []
  function glint(pos, color, radius, power, housing) {
    live.push({ pos, color, radius, power, housing })
  }
  function pulse(pos, color, radius, power, duration) {
    flares.push({ pos: pos.clone(), color, radius, power, duration, start: performance.now() * 0.001 })
  }
  function update(scene, cam, clock, comm) {
    for (let i = flares.length - 1; i >= 0; i--) {
      const e = flares[i],
        fade = 1 - Math.max(0, clock - e.start) / e.duration
      if (fade <= 0) flares.splice(i, 1)
      else {
        e.strength = e.power * fade
        e.cost = (0.7 + e.pos.distanceToSquared(cam.position)) / e.strength
      }
    }
    if (!prepared) {
      finishBake()
      prepared = true
    }
    const eye = cam.position
    uniforms.paneCount.value = 0
    if (!comm) {
      for (const aperture of panes) {
        const dx = eye.x - aperture.x,
          dz = eye.z - aperture.z
        aperture.distance =
          dx * Math.sin(aperture.turn) + dz * Math.cos(aperture.turn) < -0.05 ? Infinity : dx * dx + dz * dz
      }
      panes.sort((a, b) => a.distance - b.distance)
      for (const pane of panes) {
        if (pane.distance > 625 || uniforms.paneCount.value >= 3) break
        if (
          blocked(
            map,
            eye,
            { x: pane.x + 0.55 * Math.sin(pane.turn), z: pane.z + 0.55 * Math.cos(pane.turn) },
            0,
            4,
          )
        )
          continue
        if (!uniforms.paneCount.value) focus(pane)
        uniforms.sillOffset.value[uniforms.paneCount.value] = pane.y
        uniforms.lowGlass.value[uniforms.paneCount.value].copy(pane.dye)
        uniforms.windows.value[uniforms.paneCount.value++].set(pane.x, pane.z, pane.turn, pane.scale)
      }
    }
    if (!uniforms.paneCount.value) focus(null)
    for (const pane of high) {
      const x = eye.x - pane.x,
        z = eye.z - pane.z
      pane.order = x * pane.dx + z * pane.dz < -0.1 ? Infinity : x * x + z * z
    }
    high.sort((a, b) => a.order - b.order)
    let count = 0,
      cutoff = Math.sqrt(1200)
    if (!comm)
      for (const pane of high) {
        if (pane.order > 1200) break
        if (blocked(map, eye, pane, 0, 6.5)) continue
        if (count === 4) {
          cutoff = Math.sqrt(pane.order)
          break
        }
        uniforms.highGlass.value[count].copy(pane.dye)
        uniforms.galleries.value[count++].set(pane.x, pane.z, pane.dx, pane.dz)
      }
    // Fade out the last shaft before its slot changes sides of the room.
    const gains = uniforms.galleryGain.value
    for (let i = 0; i < count; i++) {
      const pane = uniforms.galleries.value[i]
      const delta = cutoff - Math.hypot(pane.x - eye.x, pane.y - eye.z)
      gains.setComponent(i, T.MathUtils.smoothstep(delta, 0, 1.55))
    }
    for (let i = count; i < 4; i++) uniforms.galleries.value[i].set(300, 300, 0, 0)
    if (!comm)
      for (const fixture of strips)
        if (fixture.pos.distanceToSquared(eye) < (fixture.radius + 10) ** 2) live.push(fixture)
    for (const emitter of live) emitter.cost = emitter.pos.distanceToSquared(eye) / (emitter.power + 0.01)
    live.sort((a, b) => a.cost - b.cost)
    hands.length = 0
    let next = 0
    for (const [i, u] of uniforms.sources.value.entries()) {
      u.w = 0
      if (comm) continue
      while (next < live.length) {
        const e = live[next++]
        if (e.cost > 140 || blocked(map, eye, e.pos, 0, Math.min(e.pos.y, eye.y))) continue
        u.set(e.pos.x, e.pos.y, e.pos.z, e.radius)
        const strength = e.housing
          ? e.power *
            (1 -
              T.MathUtils.smoothstep(
                (map.outage ? charge(map, e.pos, map.outage) : 0) - charge(map, e.pos),
                0.09,
                0.76,
              ))
          : e.power
        if (strength < 0.031) {
          u.w = 0
          continue
        }
        uniforms.radiance.value[i].set(e.color).multiplyScalar(strength)
        if (e.housing) uniforms.housings.value[i].copy(e.housing)
        else uniforms.housings.value[i].set(0, 0, 0, 0)
        sample(u.x, u.y, u.z, eye, e.radius, Math.min(2.38, strength * 0.26), e.color)
        break
      }
    }
    illuminate(scene, cam, comm)
    // Sample incident light on both hands from the visible fixtures.
    if (flares.length > 2) flares.sort((a, b) => a.cost - b.cost)
    for (let i = 0; i < uniforms.sparks.value.length; i++) {
      const e = flares[i],
        pos = uniforms.sparks.value[i]
      pos.w = 0
      if (!e || comm) continue
      pos.set(e.pos.x, e.pos.y, e.pos.z, e.radius)
      uniforms.energyRGB.value[i].set(e.color).multiplyScalar(e.strength * 2.1)
      if (
        e.pos.distanceToSquared(eye) < e.radius * e.radius &&
        !blocked(map, eye, e.pos, 0, Math.min(e.pos.y, eye.y))
      )
        sample(pos.x, pos.y, pos.z, eye, e.radius, 0.24 * e.strength, e.color)
    }
    // Sample the same active Drill that lights the room. Its position
    // fixes the direction of the light on equipment when the camera turns.
    const supply = charge(map, eye)
    if (supply > 0)
      for (const drill of uniforms.drills.value) {
        if (!drill.z) continue
        const at = { x: drill.x, z: drill.y }
        if (blocked(map, eye, at, 0, 2)) continue
        const r2 = (eye.x - at.x) ** 2 + (eye.z - at.z) ** 2
        sample(at.x, 2.94, at.z, eye, 25, (3.8 * drill.z * supply) / (1 + r2 * 0.017), 0xffcd89)
      }
    for (let j = 0; j < uniforms.paneCount.value; j++) {
      const w = uniforms.windows.value[j]
      sample(
        w.x,
        uniforms.sillOffset.value[j] + 5.25 * w.w,
        w.y,
        eye,
        18,
        1.14,
        0xabcfff,
        uniforms.lowGlass.value[j],
      )
    }
    for (let i = 0; i < count; i++) {
      const pane = uniforms.galleries.value[i]
      sample(
        pane.x,
        10.42,
        pane.y,
        eye,
        19,
        0.65 * gains.getComponent(i),
        0xa1cee9,
        uniforms.highGlass.value[i],
      )
    }
    for (let j = 0; j < 6; j++) {
      const lamp = uniforms.braziers.value[j]
      if (eye.distanceToSquared(lamp) > 121 || blocked(map, eye, lamp, 0, 3)) continue
      const foot = uniforms.strikePoint.value[j]
      const axis = Math.hypot(foot.x - eye.x, foot.y - eye.z)
      sample(lamp.x, lamp.y, lamp.z, eye, 11, lamp.w * (1.34 + 3.86 * Math.max(0, 1 - axis / 4)), 0xffb469)
    }
    live.length = 0
  }
  const hands = []
  function sample(x, y, z, eye, radius, power, color, dye) {
    const d = new T.Vector3(x, y, z).sub(eye)
    const gain = power * Math.max(0, 1 - d.lengthSq() / (radius * radius)) ** 2
    if (gain <= 0.002) return
    const rgb = new T.Color(color).multiplyScalar(gain)
    if (dye) rgb.multiply(dye)
    hands.push({ dir: d.normalize(), color: rgb })
  }
  const metal = material('metal'),
    floor = material('floor'),
    wall = material('wall'),
    relief = material('relief')

  return {
    hands,
    uniforms,
    gallery(x, z, turn, dye) {
      high.push({ x, z, dx: Math.sin(turn), dz: Math.cos(turn), dye })
    },
    strip(x, y, z, color, radius, power, angle, half, beam) {
      strips.push({
        pos: new T.Vector3(x, y, z),
        color,
        radius,
        power,
        housing: new T.Vector4(Math.cos(angle), -Math.sin(angle), half, beam),
      })
    },
    window(x, z, turn, scale, dye, y) {
      panes.push({ x, y, z, turn, scale, dye })
      const dx = Math.sin(turn),
        dz = Math.cos(turn)
      pool(
        x + dx * 2.7,
        z + dz * 2.7,
        '#' + new T.Color(0xbbd3ec).multiply(dye).getHexString(),
        scale * (7 + 3 * Math.abs(dx)),
        scale * (7 + 3 * Math.abs(dz)),
        0.72,
        y + 5.25 * scale,
        dx,
        dz,
      )
    },
    fill: pool,
    wire,
    update,
    glint,
    pulse,
    time: uniforms.time,
    deck: floor,
    ink: material('print'),
    hardware: material('hardware'),
    wall,
    relief,
    dress(group) {
      group.traverse((m) => {
        if (m.material?.isMeshStandardMaterial) m.material = metal
      })
      return group
    },
    dispose() {
      sun.shadow.dispose()
      hand.shadow.dispose()
      overhead.shadow.dispose()
      key.shadow.dispose()
      for (const key of ['dimmer', 'powerMap', 'obstructions']) uniforms[key].value?.dispose()
      uniforms.illumination.value?.dispose()
      uniforms.reflections.value.dispose()
    },
  }
}
