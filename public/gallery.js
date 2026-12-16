import * as T from '/three/build/three.module.min.js'

// Filter the light at the window, so looking through an arch never changes
// the colour of the neighbouring room. These are linear RGB multipliers.
const clear = new T.Color(1, 1, 1)
const tidal = new T.Color(0.27, 1.19, 1.04)
const autumn = new T.Color(0.6, 1.17, 0.5)
const pearl = new T.Color(1.18, 1.02, 0.89)
const violet = new T.Color(1.02, 0.74, 1.29)
export function glassAt(x, z) {
  if (x < -51 && z > 14) return pearl
  if (x > 51 && z < -14) return violet
  if (z < -17) return tidal
  if (z > 17) return autumn
  return clear
}

export const shaftGLSL = `
  uniform vec4 galleries[4];
  uniform vec3 highGlass[4],lowGlass[3];
  uniform vec4 galleryGain;
  uniform float sillOffset[3];
  // Project the two steel stiles and the gasket of the actual port.
  // The angular extent of the source softens shadows away from the glass.
  float portTransmission(vec2 uv,float travel){
    vec2 q=abs((uv-.5)*vec2(6.75,7.4));
    float spread=.017+.027*travel;
    float frame=min(3.176-q.x,3.531-q.y);
    float edge=smoothstep(-spread,spread,frame);
    float rail=abs(q.x-1.078);
    float mask=1.-smoothstep(.084-spread,.084+spread,rail);
    return edge*(1.-.96*mask);
  }
  vec3 shaftCoord(vec3 at,vec4 source){
    vec2 to=at.xz-source.xy;
    float d=dot(to,source.zw);
    return vec3(dot(to,vec2(source.w,-source.z))+.263*d,at.y-10.42+.81*d,d);
  }
  float shafts(vec3 q){
    float width=1.-smoothstep(2.57,3.32,abs(q.x));
    float height=1.-smoothstep(1.44,2.2,abs(q.y));
    float bar=smoothstep(.058,.197+q.z*.016,abs(abs(q.x)-1.078));
    return width*height*bar*(1.-smoothstep(10.,15.,q.z))*step(.0,q.z);
  }
`
