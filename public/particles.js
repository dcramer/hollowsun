import * as T from '/three/build/three.module.min.js'

const max = 768
const forward = new T.Vector3(0, 0, 1)
const fall = new T.Vector3(),
  m = new T.Object3D(),
  tint = new T.Color()

// Reuse one draw and a circular pool across all impacts. Simulation hit
// positions come from the server, debris and spark trajectories are cosmetic.
export class Fragments {
  constructor(scene) {
    this.pool = []
    this.next = 0
    this.mesh = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), max)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    scene.add(this.mesh)
  }
  fragment(p, v, color, radius, length, life, bounce = 0) {
    const i = this.next
    this.next = (i + 1) % max
    const f = (this.pool[i] ??= { p: new T.Vector3(), v: new T.Vector3() })
    f.p.copy(p)
    f.v.copy(v)
    Object.assign(f, { color, radius, length, life, ttl: life, bounce })
  }
  impact(p, back, type, small = false) {
    const stone = type === 'stone',
      metal = type === 'metal',
      sap = type === 'sap',
      acid = type === 'acid'
    const hot = stone || metal
    const count = small ? 4 : metal ? 25 : hot ? 14 : 17
    for (let i = 0; i < count; i++) {
      const spark = hot && (metal ? i % 4 !== 0 : i < 3)
      const v = new T.Vector3(Math.random() - 0.5, Math.random() - 0.39, Math.random() - 0.5)
      const speed = (spark ? 6 : 2) * (1 + Math.random())
      v.normalize()
        .addScaledVector(back, 0.64 + Math.random() * 0.5)
        .multiplyScalar(speed * 0.62)
      const color = spark
        ? i % 3
          ? 0xffb04b
          : 0xfff6bf
        : hot
          ? 0x796b59
          : acid
            ? 0xb5a922
            : sap
              ? 0xb82c0c
              : 0x8f1413
      this.fragment(
        p,
        v,
        color,
        spark ? 0.004 + Math.random() * 0.007 : 0.007 + Math.random() * 0.019,
        spark ? 0.011 + Math.random() * 0.014 : 0.006,
        0.19 + Math.random() * (spark ? 0.41 : 0.54),
        hot ? 0.39 : 0.07,
      )
    }
  }
  discharge(a, b, small) {
    const d = new T.Vector3().subVectors(b, a).normalize()
    if (!small)
      for (let i = 0; i < 9; i++) {
        const v = new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        v.addScaledVector(d, 1.19).multiplyScalar(2 + 5 * Math.random())
        this.fragment(a, v, i % 3 ? 0xffcb73 : 0xff7923, 0.009, 0.012, 0.054 + 0.079 * Math.random())
      }
  }
  draw(dt, comm) {
    let i = 0
    for (const f of this.pool) {
      if (f.life <= 0) continue
      // A short flash should still draw for one frame on slower devices.
      const step = f.life === f.ttl ? Math.min(dt, f.ttl * 0.45) : dt
      f.life -= step
      if (f.life <= 0) continue
      const k = f.life / f.ttl
      f.v.y -= step * 17.4
      f.p.addScaledVector(f.v, step)
      if (f.p.y < f.radius) {
        f.p.y = f.radius
        f.v.y = Math.abs(f.v.y) * f.bounce
        f.v.x *= 0.61
        f.v.z *= 0.61
      }
      const r = f.radius * Math.sqrt(k)
      m.position.copy(f.p)
      m.quaternion.setFromUnitVectors(forward, fall.copy(f.v).normalize())
      m.scale.set(r, r * 0.76, r + Math.min(0.32, f.length * f.v.length()))
      m.updateMatrix()
      this.mesh.setMatrixAt(i, m.matrix)
      this.mesh.setColorAt(i++, tint.set(f.color).multiplyScalar(k ** 0.7))
    }
    this.mesh.visible = !comm && i > 0
    this.mesh.count = i
    if (i) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.mesh.instanceColor.needsUpdate = true
    }
  }
}
