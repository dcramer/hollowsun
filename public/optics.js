import { DeckMirror, returnGLSL } from './returns.js'
import { contactGLSL, resolveGLSL } from './contact.js'
import { enamel } from './enamel.js'
import { bileFilm, visorGLSL } from './visor.js'
import { Air } from './air.js'
import * as T from '/three/build/three.module.min.js'

// Keep the tactical UI outside the lens pipeline.
export class Optics {
  constructor(software, renderer) {
    const target = (options = {}) => new T.WebGLRenderTarget(1, 1, { depthBuffer: false, ...options })
    // Retain bright emitters through the reflection and scattering passes.
    // Only use multisampling combinations supported by this driver.
    const gl = renderer.getContext()
    const hdr = !software && renderer.extensions.has('EXT_color_buffer_float')
    const format = hdr ? { type: T.HalfFloatType } : { colorSpace: T.SRGBColorSpace }
    const msaa = hdr ? gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) : [4]
    const samples = software ? 0 : Math.max(0, ...msaa.filter((n) => n <= 4))
    this.main = target({ ...format, depthBuffer: true, samples })
    this.lit = software ? null : target({ ...format, depthBuffer: true, samples })
    this.software = software
    this.deck = hdr ? new DeckMirror(format) : null
    this.spill = hdr ? target(format) : null
    this.spill?.setSize(5, 2)
    this.main.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
    this.contact = software ? null : target()
    this.mirror = software ? null : target()
    this.glow = target()
    this.temp = target()
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const uniforms = {
      keyPoints: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
      zBuffer: { value: this.main.depthTexture },
      invProjection: { value: new T.Matrix4() },
      contact: { value: this.contact?.texture },
      viewToWorld: { value: new T.Matrix4() },
      film: { value: enamel },
      helmet: { value: false },
      stain: { value: new T.Vector4(-1, 0, 0, 0) },
      bile: { value: bileFilm() },
      plane: { value: this.deck?.target.texture },
      hasPlane: { value: false },
      spill: { value: this.spill?.texture },
      handDepth: { value: null },
      fromLamp: { value: new T.Matrix4() },
      projection: { value: new T.Matrix4() },
      hasSpill: { value: false },
      mirror: { value: this.mirror?.texture },
      sceneColor: { value: this.main.texture },
      glow: { value: this.glow.texture },
      axis: { value: new T.Vector2() },
      frame: { value: this.temp.texture },
      pixel: { value: new T.Vector2() },
    }
    this.u = uniforms
    const pass = (fragmentShader) =>
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 p; void main(){p=uv; gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:
          'uniform sampler2D sceneColor,frame,glow; uniform vec2 axis,pixel; varying vec2 p;\n' +
          fragmentShader,
      })
    // Sample the resolved scene depth before the transparent air or view
    // model pass. Reconstruct neighbouring surfaces in metres. The finite
    // radius prevents a distant silhouette from bleeding onto the wall.
    if (this.contact) {
      this.density = pass(contactGLSL)
      this.sampleLamp = this.spill ? pass(returnGLSL) : null
      // The deck's scattered light is already in sceneColor. Trace the
      // narrow wet lobe against this frame before compositing air or hands.
      // Reject a ray that leaves the screen or crosses the back of a wall.
      this.trace = pass(`
        uniform sampler2D zBuffer,film,plane;
        uniform bool hasPlane;
        uniform mat4 viewToWorld,invProjection;
        vec3 pointAt(vec2 at){
          vec4 v=invProjection*vec4(at*2.-1.,texture2D(zBuffer,at).r*2.-1.,1.);
          return v.xyz/v.w;
        }
        vec3 reflection(vec3 v,vec3 pos){
          vec2 uv=pos.zx*.217;
          vec3 stains=texture2D(film,uv*.92).rgb;
          vec3 grit=texture2D(film,uv*4.68).rgb;
          float wet=smoothstep(.47,.67,stains.b*.76+grit.r*.24);
          vec3 normal=normalize(vec3((stains.r-.5)*.086,1.,(grit.g-.42)*.112));
          vec3 n=normal*mat3(viewToWorld);
          vec3 dir=reflect(normalize(v),n);
          float edge=1.-abs(dot(normalize(v),n));
          float fade=(.054+.417*edge*edge)*(.193+.807*wet)*(1.-smoothstep(7.,21.,-v.z));
          if(hasPlane){
            // The same surface wear that breaks the direct light breaks
            // reflected silhouettes. Use broader lobes on dry paint.
            vec2 ripple=vec2(stains.g-.5,grit.g-.5)*vec2(.026,.074);
            vec2 tap=vec2(p.x,1.-p.y)+ripple*(.94-.52*wet);
            float rough=1.88-1.47*wet+.47*(1.-edge);
            vec3 reflected=textureLod(plane,tap,rough).rgb*.56;
            vec2 spread=vec2(.0007,.0023)*(1.+2.*(1.-wet));
            reflected+=.22*(textureLod(plane,tap+spread,rough).rgb+textureLod(plane,tap-spread,rough).rgb);
            return min(reflected,vec3(2.5))*fade*1.54;
          }
          vec2 lens=.5/vec2(invProjection[0][0],invProjection[1][1]);
          float t=.045;
          for(int i=0;i<21;i++){
            float stride=.061+.217*t;
            t+=stride;
            vec3 q=v+dir*t;
            if(q.z>-.25)break;
            vec2 sampleUV=.5-lens*q.xy/q.z;
            float boundary=max(abs(sampleUV.x-.5),abs(sampleUV.y-.5));
            if(boundary>.495)break;
            float delta=pointAt(sampleUV).z-q.z;
            if(delta<0.)continue;
            if(delta>stride+.23)break;
            float low=t-stride;
            for(int j=0;j<4;j++){
              float mid=(low+t)*.5;
              q=v+dir*mid;
              sampleUV=.5-lens*q.xy/q.z;
              if(pointAt(sampleUV).z>q.z)t=mid;
              else low=mid;
            }
            vec3 hit=pointAt(sampleUV);
            if(abs(hit.z-q.z)>.23 || (viewToWorld*vec4(hit,1.)).y<.041) break;
            vec2 jitter=pixel*(.92+min(t,4.));
            vec3 color=texture2D(sceneColor,sampleUV).rgb*.5;
            color+=.25*(texture2D(sceneColor,sampleUV+jitter).rgb+texture2D(sceneColor,sampleUV-jitter).rgb);
            return color*fade*(1.-smoothstep(.33,.5,boundary))*(1.-smoothstep(4.,12.,t));
          }
          return vec3(0.);
        }
        void main(){
          vec3 v=pointAt(p);
          vec3 pos=(viewToWorld*vec4(v,1.)).xyz;
          float signal=dot(texture2D(sceneColor,p).rgb,vec3(.28,.59,.13));
          vec3 bounce=vec3(0.);
          if(abs(pos.y)<.019 && -v.z<21.){
            bounce=reflection(v,pos)*(.66+.34*smoothstep(.001,.016,signal));
          }
          gl_FragColor=vec4(sqrt(max(vec3(0.),bounce)),clamp(-v.z/40.,0.,1.));
        }`)
      this.attenuation = pass(resolveGLSL)
    }
    this.extract = pass(`
      vec3 lobe(vec2 v){
        vec3 rgb=texture2D(sceneColor,v).rgb;
        float high=max(max(rgb.r,rgb.g),rgb.b);
        return rgb*smoothstep(.21,.95,high);
      }
      void main(){
        vec2 a=pixel*1.25;
        gl_FragColor=vec4(.25*(lobe(p+a)+lobe(p-a)+lobe(p+vec2(a.x,-a.y))+lobe(p+vec2(-a.x,a.y))),1.);
      }`)
    this.blur = pass(`
      void main(){
        vec3 rgb=texture2D(frame,p).rgb*.227027;
        rgb+=(texture2D(frame,p+axis*1.384615).rgb+texture2D(frame,p-axis*1.384615).rgb)*.316216;
        rgb+=(texture2D(frame,p+axis*3.230769).rgb+texture2D(frame,p-axis*3.230769).rgb)*.070270;
        gl_FragColor=vec4(rgb,1.);
      }`)
    this.finish = pass(`
      ${visorGLSL}
      void main(){
        vec3 col=texture2D(sceneColor,p).rgb;
        vec3 bloom=texture2D(glow,p).rgb;
        if(helmet)col=throughGlass(col,bloom);
        float len=length(p-.5);
        float light=max(max(col.r,col.g),col.b);
        float luma=dot(col,vec3(.28,.59,.13));
        col=mix(vec3(luma),col,.77);
        col*=vec3(.965,.995,1.048);
        col+=bloom*.423+col*light*.085;
        col*=1.-.69*len*len;
        col=pow(col,vec3(1.187,1.18,1.173));
        col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        gl_FragColor=vec4(max(vec3(0.),col+grain*.00165),1.);
        #include <colorspace_fragment>
      }`)
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.finish)
    this.quad.frustumCulled = false
  }
  draw(renderer, scene, cam, hands, visor, seconds) {
    this.u.helmet.value = !!hands?.active && !hands.creature
    if (visor) this.u.stain.value.set(seconds - visor[0], visor[1], visor[2], visor[3])
    else this.u.stain.value.x = -1
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    this.main.setSize(w, h)
    const x = Math.ceil(w / 5),
      y = Math.ceil(h / 5)
    this.glow.setSize(x, y)
    this.temp.setSize(x, y)
    this.u.pixel.value.set(1 / w, 1 / h)
    this.u.sceneColor.value = this.main.texture
    renderer.setRenderTarget(this.main)
    renderer.clear()
    renderer.render(scene, cam)
    if (this.contact) {
      const { sources, radiance, braziers, windows, paneCount, sillOffset } = scene.userData.light.uniforms
      const light = scene.userData.light.uniforms
      this.u.hasPlane.value = this.deck?.draw(renderer, scene, cam, w, h) ?? false
      this.u.hasSpill.value = !!this.spill && light.sightMode.value === 1
      if (this.u.hasSpill.value) {
        this.u.handDepth.value = light.handDepth.value
        this.u.fromLamp.value.copy(light.handView.value).invert().premultiply(cam.matrixWorldInverse)
        this.u.projection.value.copy(cam.projectionMatrix)
        renderer.setRenderTarget(this.spill)
        this.quad.material = this.sampleLamp
        renderer.render(this.quad, this.camera)
      }
      if (hands) {
        const finish = hands.material.uniforms
        finish.reflected.value = this.u.hasSpill.value
        finish.lampReturn.value = this.u.spill.value
      }
      const points = this.u.keyPoints.value
      const key = (i, x, y, z, power) => {
        const pos = points[i]
        pos.set(x, y, z, 1).applyMatrix4(cam.matrixWorldInverse)
        pos.w = power
      }
      for (let i = 0; i < 2; i++) {
        const q = sources.value[i],
          c = radiance.value[i]
        key(i, q.x, q.y, q.z, q.w > 0 ? Math.max(c.r, c.g, c.b) : 0)
      }
      const lamp = braziers.value[0],
        pane = windows.value[0]
      key(2, lamp.x, lamp.y, lamp.z, lamp.w * 12)
      key(3, pane.x, sillOffset.value[0] + 5.25 * pane.w, pane.y, paneCount.value ? 19 : 0)
      this.contact.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
      this.lit.setSize(w, h)
      this.u.invProjection.value.copy(cam.projectionMatrixInverse)
      this.mirror.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
      this.u.viewToWorld.value.copy(cam.matrixWorld)
      this.quad.material = this.trace
      renderer.setRenderTarget(this.mirror)
      renderer.render(this.quad, this.camera)
      this.quad.material = this.density
      renderer.setRenderTarget(this.contact)
      renderer.render(this.quad, this.camera)
      this.quad.material = this.attenuation
      renderer.setRenderTarget(this.lit)
      renderer.render(this.quad, this.camera)
      this.u.sceneColor.value = this.lit.texture
    }
    this.air ??= new Air(scene.userData.light, this.main.depthTexture, this.software)
    this.air.draw(renderer, this.quad, this.camera, cam, this.lit ?? this.main)
    hands?.render(renderer)
    const step = (material, out) => {
      this.quad.material = material
      renderer.setRenderTarget(out)
      renderer.render(this.quad, this.camera)
    }
    step(this.extract, this.glow)
    this.u.axis.value.set(1.6 / x, 0)
    this.u.frame.value = this.glow.texture
    step(this.blur, this.temp)
    this.u.axis.value.set(0, 1.18 / y)
    this.u.frame.value = this.temp.texture
    step(this.blur, this.glow)
    step(this.finish, null)
  }
  dispose() {
    this.u.bile.value.dispose()
    this.deck?.target.dispose()
    this.spill?.dispose()
    this.sampleLamp?.dispose()
    this.air?.dispose()
    this.lit?.dispose()
    this.density?.dispose()
    this.trace?.dispose()
    this.mirror?.dispose()
    this.attenuation?.dispose()
    this.contact?.dispose()
    for (const a of [
      this.main,
      this.temp,
      this.glow,
      this.extract,
      this.blur,
      this.finish,
      this.quad.geometry,
    ])
      a.dispose()
  }
}
