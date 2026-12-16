import * as T from '/three/build/three.module.min.js'
import { textureAsset } from './assets.js'
import { actorSight } from './vision.js'
import { shellGLSL } from './finish.js'
const surfaces = ['chitin', 'crown', 'damascene'].map((name) => {
  const m = textureAsset(name)
  m.wrapS = m.wrapT = T.RepeatWrapping
  m.anisotropy = 4
  return m
})
export const chitin = surfaces[0]
// The projected texture is strongest on the face seen in the study. Baked
// colour, cavity shadows and triplanar surface detail wrap the entire model.
const textures = new Map()
export function patina(name, human) {
  if (!textures.has(name)) {
    const atlas = textureAsset(name)
    atlas.colorSpace = T.SRGBColorSpace
    atlas.anisotropy = 8
    textures.set(name, atlas)
  }
  const atlas = textures.get(name)
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: human ? 0.19 : 0.012,
    roughness: 0.82,
    side: T.DoubleSide,
  })
  const body = name === 'sculpts'
  m.customProgramCacheKey = () => name + (human ? 'steel' : 'hide')
  m.onBeforeCompile = (s) => {
    s.uniforms.atlas = { value: atlas }
    s.uniforms.detailMap = { value: surfaces[human ? 2 : 1] }
    s.uniforms.boneMap = { value: surfaces[0] }
    s.vertexShader =
      'attribute float visibleWeight,cavity;varying vec4 refCoord;varying vec3 rest,axis;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    refCoord=vec4(uv,visibleWeight,cavity);
    rest=position;axis=abs(normal);
    #include <begin_vertex>
  `,
      )
    s.fragmentShader =
      'uniform sampler2D atlas,detailMap,boneMap; varying vec4 refCoord;varying vec3 rest,axis;\n' +
      s.fragmentShader
        .replace('#include <packing>', '#include <packing>\n' + (body && !human ? shellGLSL : ''))
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec4 art=texture2D(atlas,refCoord.xy);
    vec3 weights=pow(axis,vec3(4.));
    weights/=max(.001,weights.x+weights.y+weights.z);
    vec3 p=rest*1.65;
    vec3 scutes=texture2D(detailMap,p.zy).rgb*weights.x+
          texture2D(detailMap,p.xz).rgb*weights.y+
          texture2D(detailMap,p.xy).rgb*weights.z;
    float ivory=smoothstep(.14,.48,diffuseColor.r);
    vec3 grooves=texture2D(boneMap,vec2(rest.x+rest.z*.66,rest.y-rest.z*.47)*2.71).rgb;
    float grain=mix(scutes.r,grooves.r,ivory);
    // The atlas carries some of the lighting from the original painting.
    // Pull bright texels back toward the surrounding vertex pigment.
    float paintedLight=smoothstep(.18,.72,dot(art.rgb,vec3(.29,.59,.12)));
    vec3 dyed=mix(diffuseColor.rgb,art.rgb,(.87-.39*paintedLight)*refCoord.z*smoothstep(.3,.89,art.a));
    float relief=dot(dyed,vec3(.24,.61,.15));
    vec3 reflection=vec3(1.);
    float cloth=0.,plate=0.;
    ${
      !body
        ? `
    diffuseColor.rgb=pigmentColor(pow(max(dyed,vec3(.0)),vec3(${human ? '1.10' : '1.15'}))*(.43+grain*1.18));
    ${human ? '' : 'diffuseColor.rgb*=mix(vec3(.57,.52,.6),vec3(.99,.91,.77),smoothstep(.093,.81,grain));'}
    `
        : human
          ? `
    // Separate the garnet mantle from gilt edging and the blue-black cuirass.
    cloth=smoothstep(.5,.76,(dyed.r-dyed.g)/(.019+dyed.r));
    float gilt=smoothstep(.22,.48,(dyed.g-dyed.b)/(.03+dyed.g))*smoothstep(.08,.18,dyed.g);
    vec3 steel=relief*vec3(.43,.84,1.53);
    vec3 clothColor=dyed*vec3(1.30,.41,.60);
    vec3 weave=mix(steel,dyed*vec3(1.12,1.08,.82),gilt);
    diffuseColor.rgb=pigmentColor(mix(weave,clothColor,cloth)*(.68+grain*1.04));
    reflection=mix(vec3(.63,1.,1.55),vec3(1.25,.91,.55),gilt);
    `
          : `
    float facing=dot(normalize(vNormal),normalize(vViewPosition));
    diffuseColor.rgb=cuticleColor(dyed,grain,facing,ivory,plate,reflection)*(.56+.72*grain);
    `
    }
  `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    float exposed=smoothstep(.13,.65,grain)*(1.-refCoord.w);
    roughnessFactor=${!body ? '.8-.15*exposed' : human ? 'mix(.67-.21*exposed,.94,cloth)' : '.78-.13*exposed-.17*plate+.038*ivory'};
  `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
    #include <metalnessmap_fragment>
    metalnessFactor=${body && human ? '.48*(1.-cloth)' : 'metalnessFactor'};
  `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    float ht=grain*${body ? '.0019' : '.004'}+relief*.00115;
    normal=reliefNormal(-vViewPosition,normal,ht,1.);
  `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    diffuseColor.rgb*=1.-.85*refCoord.w;
    outgoingLight*=1.-.85*refCoord.w;
    #include <opaque_fragment>
  `,
        )
    actorSight(s, human, 'reflection')
  }
  return m
}
export function sculpt(count, encoded, skin = null) {
  const stride = skin ? 22 : 14
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  const words = new Int16Array(bytes.buffer, 0, (count * stride) / 2),
    g = new T.BufferGeometry()
  const colors = [],
    normals = [],
    coords = [],
    groups = [],
    weights = [],
    visibility = [],
    cavity = [],
    uv = [],
    color = new T.Color()
  for (let j = 0; j < count; j++) {
    const b = j * stride,
      i = b / 2,
      units = skin ? 7000 : 4500
    coords.push(words[i] / units, words[i + 1] / units, words[i + 2] / units)
    color.setRGB(bytes[b + 6] / 255, bytes[b + 7] / 255, bytes[b + 8] / 255, T.SRGBColorSpace)
    colors.push(color.r, color.g, color.b)
    visibility.push((bytes[b + 9] & 15) / 15)
    cavity.push((bytes[b + 9] >> 4) / 15)
    if (skin) {
      // Octahedral normals preserve the shape of the high resolution sculpt.
      const u = words[i + 5] & 65535,
        v = words[i + 6] & 65535

      const x = ((u & 4095) / 4095) * 2 - 1,
        y = (v / 4095) * 2 - 1
      const z = 1 - Math.abs(x) - Math.abs(y)
      const fold = Math.max(-z, 0)
      normals.push(x - Math.sign(x) * fold, y - Math.sign(y) * fold, z)
    } else uv.push((words[i + 5] & 65535) / 65535, 1 - (words[i + 6] & 65535) / 65535)
    if (skin)
      for (let a = 0; a < 4; a++) {
        groups.push(bytes[b + 14 + a])
        weights.push(bytes[b + 18 + a] / 255)
      }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (skin) {
    const chart = Uint8Array.from(atob(skin), (c) => c.charCodeAt(0))
    const stride = chart.length / (count * 2)
    const buffer = new T.InterleavedBuffer(new Uint16Array(chart.buffer), stride)
    g.setAttribute('uv', new T.InterleavedBufferAttribute(buffer, 2, 0, true))
    if (stride === 5) g.setAttribute('dorsal', new T.InterleavedBufferAttribute(buffer, 3, 2, true))
  } else g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('cavity', new T.Float32BufferAttribute(cavity, 1))
  g.setAttribute('visibleWeight', new T.Float32BufferAttribute(visibility, 1))
  if (skin) g.setAttribute('skinIndex', new T.Uint16BufferAttribute(groups, 4))
  if (skin) g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer, count * stride), 1))
  if (skin) {
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    g.normalizeNormals()
  } else g.computeVertexNormals()
  return g
}
