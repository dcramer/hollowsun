// Shared response curves in world units. Sprint drops when a Vanguard
// shoulders the weapon. Small hunters retain their sideways acceleration.
export function sprint(p) {
  const i = p.input
  return (
    !!i?.sprint &&
    !i.sneak &&
    !i.crouch &&
    !(p.crouch > 0.05) &&
    (p.t || (i.f > 0.15 && !i.aim && !i.fire && !p.reload))
  )
}
export const weight = [1, 1.26, 0.84, 1.28, 1.53]
export const velocity = [315, 217, 245, 462, 337]
export const kick = [0.014, 0.039, 0.009, 0.036, 0.021]
export function accuracy(p) {
  const focus = p.input.aim
  const moving = Math.min(1, p.walk / 4.8)
  const bloom = p.bloom || 0
  const cone = (p.ground ? 0 : 0.037) + moving * (focus ? 0.008 : 0.021) + bloom * (focus ? 0.011 : 0.031)
  return { cone, lift: bloom * kick[p.k] * (focus ? 1.23 : 2.37) }
}
