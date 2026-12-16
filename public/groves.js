import * as T from '/three/build/three.module.min.js'
import { Parts, halo } from './models.js'

const seedPod = new T.SphereGeometry(1, 14, 10)
const stone = 0x302028,
  ivory = 0xc0a794
const vector = (...v) => new T.Vector3(...v)
const mix = (a, b, u) => a.clone().lerp(b, u)
// Taper a parallel-transport tube along a spline, keeping the bark ridges
// continuous even as the branch turns past vertical.
function branch(b, points, root, tip, color, n = 10, lit = false) {
  const path = new T.CatmullRomCurve3(points)
  const geo = new T.TubeGeometry(path, n, 1, 7, false)
  const p = geo.getAttribute('position')
  for (let j = 0; j <= n; j++) {
    const v = path.getPointAt(j / n),
      size = root + ((tip - root) * j) / n
    for (let i = 0; i <= 7; i++) {
      const idx = j * 8 + i
      const next = vector()
        .fromBufferAttribute(p, idx)
        .sub(v)
        .multiplyScalar(size * (1 + 0.1 * Math.sin(i * 3.59 + j * 0.57)))
        .add(v)
      p.setXYZ(idx, next.x, next.y, next.z)
    }
  }
  b.add(geo, color, 0, 0, 0, 1, 1, 1, 0, 0, 0, lit)
}
function tree(rand, light) {
  const b = new Parts(),
    leaves = new Parts()
  const bark = [0x42272b, 0x382127, 0x5f3727]
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3
    const x = Math.cos(a),
      z = Math.sin(a)
    const root = vector(x * 0.73, -0.6, z * 0.73)
    const knot = vector(0.35 * x, 1.4, 0.35 * z)
    const fork = vector(1.414 * x, 3.4 + rand() * 1.9, z * 1.414)
    branch(b, [root, knot, vector(0.16 + 0.42 * x, 2.62, 0.56 * z - 0.21), fork], 0.45, 0.19, bark[k % 3])
    branch(b, [root, knot.clone().multiplyScalar(1.13), fork], 0.064, 0.022, 0xce7022)
    for (let j = 0; j < 4; j++) {
      const theta = a + (rand() - 0.5) * 1.62
      const end = vector(
        Math.cos(theta) * (2 + rand() * 3),
        5.57 + rand() * 3.5,
        Math.sin(theta) * (2 + rand() * 3),
      )
      const split = mix(fork, end, 0.53).add(vector(x, 0.4 * rand(), z))
      branch(b, [fork, split, end], 0.195, 0.015, bark[j % 3], 8)
      for (let m = 0; m < 4; m++) {
        const twig = mix(split, end, m / 4)
        const fin = twig.clone().add(vector(1.5 * (rand() - 0.5), rand() * 1.43, 1.91 * (rand() - 0.5)))
        branch(b, [twig, mix(twig, fin, 0.62).add(vector(0.12, 0, 0.19)), fin], 0.058, 0.003, bark[2], 5)
        for (let i = 0; i < 22; i++) {
          const petal = mix(twig, fin, rand()).add(vector(rand() - 0.5, rand() - 0.5, rand() - 0.5))
          const tint = [0x8b1624, 0xdf3924, 0xe26521, 0xf99b3f, 0xa32320][i % 5]
          leaves.gem(
            tint,
            petal.x,
            petal.y,
            petal.z,
            0.085,
            0.181,
            0.023,
            rand() * 3,
            rand() * 3,
            rand() * 3,
            i % 11 === 0,
          )
        }
      }
    }
  }
  const g = light.dress(b.group())
  g.add(light.dress(leaves.group()))
  return g
}
function cocoon(rand, light, tex) {
  const b = new Parts()
  b.add(seedPod, 0x441526, 0, 0, 0, 0.56, 1.02, 0.56)
  b.add(seedPod, 0xbb3c13, 0, -0.12, 0.021, 0.52, 0.98, 0.536, 0, 0, 0, true)
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6
    const x = Math.cos(a),
      z = Math.sin(a)
    branch(
      b,
      [
        vector(0, 2.91, 0),
        vector(0.22 * x, 1.13, 0.22 * z),
        vector(0.55 * x, -0.27, 0.55 * z),
        vector(0.12 * x, -1.12, 0.12 * z),
      ],
      0.134,
      0.039,
      j % 2 ? 0x89382c : stone,
    )
    if (j % 2)
      branch(
        b,
        [
          vector(0.46 * x, 0.21, 0.52 * z),
          vector(0.21 * x, -0.96, 0.21 * z),
          vector(0.17 * x, -1.59 - rand(), 0.17 * z),
        ],
        0.035,
        0.004,
        ivory,
        7,
      )
  }
  const g = light.dress(b.group()),
    pulse = halo(tex.halo, 0xff571b, 3.26, 0.63)
  pulse.position.set(0, -0.6, 0.37)
  g.add(pulse)
  return g
}
function nest(rand, light) {
  const b = new Parts()
  for (let j = 0; j < 13; j++) {
    const side = j % 2 ? 1 : -1
    const root = vector(0, -0.31, rand() * 0.3)
    const ridge = vector(side * 0.32, 2.1, rand() * 0.47)
    const split = vector(side * rand() * 0.68, 5.7, rand() * 0.85)
    const end = vector(side * (rand() * 5 + 0.92), 7 + rand() * 4, rand() * 2)
    branch(b, [root, ridge, split, end], 0.245, 0.03, j % 3 === 0 ? 0x733138 : 0x361426)
    if (j % 2)
      branch(
        b,
        [root, ridge, split, end].map((q) => q.clone().add(vector(0.085, 0, 0.142))),
        0.044,
        0.008,
        0xb63213,
        11,
        true,
      )
    for (let i = 0; i < 5; i++) {
      const position = mix(split, end, 0.2 + i * 0.16)
      branch(
        b,
        [
          position,
          position.clone().add(vector(0, -0.38, 0.53)),
          position.clone().add(vector(-0.14, -1.22 * rand() - 0.45, 0.4)),
        ],
        0.112,
        0.006,
        j % 2 ? stone : ivory,
        6,
      )
    }
    const tip = vector(side * rand() * 3, 0.016, rand() * 2.66)
    branch(b, [root, mix(root, tip, 0.42).add(vector(0, 0.29, 0.18)), tip], 0.186, 0.013, stone, 7)
  }
  return light.dress(b.group())
}
function crystal(rand, light) {
  const b = new Parts()
  for (let n = 0; n < 16; n++) {
    const a = (n * Math.PI * 2) / 16,
      h = rand() * 1.6 + 0.57
    const x = Math.sin(a),
      z = Math.cos(a)
    const r = 0.25 + rand() * 0.69
    b.gem(0x74bcd1, x * r, 0.68 * h, z * r, 0.264, h, 0.329, 0.251 * z, 0, -0.251 * x)
    b.gem(0x96efff, x * r, 0.74 * h, z * r, 0.142, h * 0.98, 0.13, 0.251 * z, 0, -0.251 * x, true)
  }
  return light.dress(b.group())
}
export function groves(map, light, tex, rand, place, ceiling) {
  const wood = tree(rand, light),
    shell = cocoon(rand, light, tex),
    thorns = nest(rand, light),
    ice = crystal(rand, light)
  const sacs = [],
    { s } = map
  for (const cover of map.walls) {
    if (cover.kind === 'wall' || cover.kind === 'seal' || cover.kind === 'pinnacle') continue
    if (cover.z > 15 * s) place(wood, cover.x, cover.h * 0.93, cover.z, rand() * 6, 0.89, ceiling, 54)
    if (cover.z < -15 * s) {
      place(ice, cover.x, cover.h, cover.z, rand() * 6, 0.91, ceiling, 49)
      place(ice, cover.x + 0.71, cover.h, cover.z - 0.66, rand() * 6, 0.48, ceiling, 49)
    }
  }
  for (const door of map.doors) {
    if (door.axis || door.x < 15 * s) continue
    const face = door.x > 39 * s ? 1 : -1
    for (const side of [-1, 1]) {
      const z = door.z + side * (door.d / 2 + 0.51)
      const x = door.x + face * (door.w / 2 + 0.21)
      place(thorns, x, 0, z, (face * Math.PI) / 2, door.x > 39 * s ? 1 : 0.75, ceiling, 36)
      for (let i = 0; i < 3; i++) {
        const size = 0.44 + rand() * 0.35
        const cluster = place(
          shell,
          x + face * (0.26 + rand() * 0.64),
          4.2 + rand() * 2.5,
          z - side * i * 0.529,
          0,
          size,
          ceiling,
          32,
        )
        sacs.push({ cluster, size })
      }
    }
  }
  // Falling leaves, and the rain gutter over the submerged northern cloister.
  const petals = new Parts(),
    rain = new Parts()
  for (let i = 0; i < 680; i++) {
    petals.gem(
      i % 3 ? 0xd44220 : 0xf59a3c,
      (rand() - 0.5) * 116,
      rand() * 9,
      rand() * 20,
      0.032,
      0.068,
      0.016,
      rand() * 6,
      rand() * 6,
      0,
      i % 4 === 0,
    )
    rain.box(
      0xb1dbff,
      (rand() - 0.5) * 111,
      rand() * 12,
      -rand() * 21,
      0.008,
      0.19 + rand() * 0.29,
      0.008,
      0,
      0,
      0.035,
      true,
    )
  }
  function fall(parts, sign, height, speed) {
    const g = parts.group()
    const u = { value: 0 }
    for (const mesh of g.children) {
      // Wrap the whole falling object at once. Wrapping individual vertices
      // stretches triangles between the floor and the ceiling for one frame.
      const size = sign < 0 ? 36 : 24 // vertices in an expanded box or octahedron
      const p = mesh.geometry.attributes.position
      const centers = new Float32Array(p.count)
      for (let i = 0; i < p.count; i += size) {
        let y = 0
        for (let j = i; j < i + size; j++) y += p.getY(j)
        centers.fill(y / size, i, i + size)
      }
      mesh.geometry.setAttribute('dropHeight', new T.BufferAttribute(centers, 1))
      const mat = (mesh.material = new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: sign < 0 ? 0.17 : 0.82,
        depthWrite: false,
      }))
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.cycle = u
        shader.vertexShader =
          'attribute float dropHeight; uniform float cycle;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `vec3 transformed=position;
             float y=mod(dropHeight-cycle,${height}.);
             transformed.y+=y-dropHeight;
             transformed.x+=.25*sin(y+position.z);`,
          )
      }
      mat.customProgramCacheKey = () => String(height)
    }
    g.position.z = sign * 15 * s
    g.scale.set(s, 1, s)
    ceiling.add(g)
    return (time) => {
      u.value = time * speed
    }
  }
  const rainTick = fall(rain, -1, 12, 9),
    leafTick = fall(petals, 1, 9, 1.2)
  return (time) => {
    rainTick(time)
    leafTick(time)
    for (const { cluster, size } of sacs) {
      if (cluster.visible)
        light.glint(
          cluster.position,
          0xff451e,
          7.5,
          size * (8.6 + Math.sin(time * 2.6 + cluster.position.z) * 1.8),
        )
      cluster.scale.x = cluster.scale.z = size * (1 + 0.06 * Math.sin(time * 2.6 + cluster.position.z))
    }
  }
}
