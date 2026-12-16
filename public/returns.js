import * as T from '/three/build/three.module.min.js'

// The camera across the water plane can see a lamp above the field of
// view, or the back of an object that occludes its own reflection. Preserve
// the eye camera's lateral axis so a floor pixel maps to (u,1-v).
export class DeckMirror {
  constructor(format) {
    this.camera = new T.PerspectiveCamera()
    this.plane = new T.Plane()
    this.clip = new T.Vector4()
    this.corner = new T.Vector4()
    this.target = new T.WebGLRenderTarget(1, 1, {
      ...format,
      generateMipmaps: true,
      minFilter: T.LinearMipMapLinearFilter,
    })
  }
  draw(renderer, scene, eye, width, height) {
    if (eye.position.y < 0.03 || eye.rotation.x > (eye.fov * Math.PI) / 360 + 0.09) return false
    const { camera, plane, clip, corner, target } = this
    camera.position.copy(eye.position)
    camera.position.y *= -1
    const q = eye.quaternion
    camera.quaternion.set(-q.x, q.y, -q.z, q.w)
    camera.updateMatrixWorld()
    // Replace only the near clipping plane. Geometry under the deck
    // would otherwise completely obscure the reflected room.
    plane.setComponents(0, 1, 0, -0.021).applyMatrix4(camera.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(eye.projectionMatrixInverse)
    const scale = clip.dot(corner)
    if (scale < 0.001) return false
    clip.multiplyScalar(2 / scale)
    const m = camera.projectionMatrix.copy(eye.projectionMatrix).elements
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + 1
    m[14] = clip.w
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    target.setSize(Math.ceil(width / 3), Math.ceil(height / 3))
    renderer.setRenderTarget(target)
    renderer.clear()
    const update = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    try {
      renderer.render(scene, camera)
    } finally {
      renderer.shadowMap.autoUpdate = update
    }
    return true
  }
}

// The light's own depth camera chooses five patches inside the beam.
// Reproject to get colour from this frame only. Reject a patch if it is
// offscreen, hidden from the viewer or outside the reach of the light.
export const returnGLSL = `
  #include <packing>
  uniform sampler2D handDepth,zBuffer;
  uniform mat4 fromLamp,projection;
  void main(){
    int i=int(gl_FragCoord.x);
    float a=1.5707963*float(i)+.48;
    vec2 uv=.5+(i==0?0.:.169)*vec2(cos(a),sin(a));
    float depth=unpackRGBAToDepth(texture2D(handDepth,uv));
    vec4 hit=fromLamp*vec4(uv,depth,1.);
    vec3 pos=hit.xyz/max(.00001,hit.w);
    vec4 clip=projection*vec4(pos,1.);
    vec3 screen=.5+.5*clip.xyz/max(clip.w,.00001);
    vec3 sum=vec3(0.);
    if(pos.z<-.1&&pos.z>-12.&&all(lessThan(abs(screen.xy-.5),vec2(.48)))){
      for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
        vec2 tap=screen.xy+vec2(float(x),float(y))*.008;
        float gap=abs(texture2D(zBuffer,tap).r-screen.z);
        sum+=min(texture2D(sceneColor,tap).rgb,vec3(.76))*(1.-smoothstep(.006,.019,gap*clip.w));
      }
    }
    gl_FragColor=vec4(gl_FragCoord.y<1.?pos:sum*.059,1.);
  }`
