// Wind carries smoking embers across the foreground. Stop drawing when
// WebGL owns the display or the page is no longer visible.
export function titleScene() {
  const menu = document.querySelector('#menu'),
    nav = menu.querySelector('nav'),
    choices = [...nav.children]
  function select(button) {
    for (const node of choices) node.classList.toggle('active', node === button)
  }
  select(choices[0])
  for (const button of choices) {
    button.addEventListener('pointerenter', () => select(button))
    button.addEventListener('focus', () => select(button))
  }
  nav.addEventListener('pointerleave', () =>
    select(choices.includes(document.activeElement) ? document.activeElement : choices[0]),
  )
  document.addEventListener('keydown', (e) => {
    if (menu.hidden || !document.querySelector('#overlay').hidden || e.altKey || e.metaKey || e.ctrlKey)
      return
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.code)) return
    const next =
      e.code === 'Home'
        ? 0
        : e.code === 'End'
          ? choices.length - 1
          : choices.findIndex((el) => el.classList.contains('active')) + (e.code === 'ArrowUp' ? -1 : 1)
    e.preventDefault()
    choices[(next + choices.length) % choices.length].focus()
  })
  const ambient = menu.querySelector('canvas'),
    ctx = ambient.getContext('2d')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const ash = Array.from({ length: 145 }, () => ({
    x: Math.random(),
    y: Math.random(),
    s: 0.32 + 1.6 * Math.random() ** 4,
    a: Math.random() * 7,
  }))
  let id,
    last = 0
  function draw(now) {
    id = requestAnimationFrame(draw)
    if (now - last < 31) return
    const dt = Math.min(67, now - last) / 1000,
      t = now * 0.001
    last = now
    const w = innerWidth,
      h = innerHeight
    if (ambient.width !== w || ambient.height !== h) {
      ambient.width = w
      ambient.height = h
    }
    ctx.clearRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    const wind = 0.054 + 0.016 * Math.sin(t * 0.63) + 0.014 * Math.cos(t * 1.59)
    for (const p of ash) {
      p.x -= dt * p.s * (wind + 0.022 * Math.sin(p.a + 4 * t))
      p.y -= dt * p.s * (0.04 + 0.027 * Math.cos(p.a + 3.7 * t) + 0.018 * Math.cos(7 * p.x + 2 * t))
      if (p.x < 0 || p.y < 0) {
        p.x = 0.48 + 0.71 * Math.random()
        p.y = 0.73 + 0.41 * Math.random()
      }
      const heat = Math.sin(t * 3 + p.a + p.x * 12) * 0.37 + 0.56
      ctx.globalAlpha = heat * Math.min(1, p.x * 3, p.y * 4) * 0.78
      ctx.strokeStyle = p.a < 4 ? '#ff6f25' : '#ffb174'
      ctx.lineWidth = p.s * 0.88
      const x = p.x * w,
        y = p.y * h
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 3 * p.s * p.s, y + 2 * p.s * (1 + Math.cos(t * 3 + p.a)))
      ctx.stroke()
      if (p.s > 1) {
        const size = 6 * p.s
        const glow = ctx.createRadialGradient(x, y, 0, x, y, size)
        glow.addColorStop(0, '#ff4206b0')
        glow.addColorStop(1, '#ff210000')
        ctx.fillStyle = glow
        ctx.fillRect(x - size, y - size, size * 2, size * 2)
      }
    }
  }
  function toggle() {
    cancelAnimationFrame(id)
    if (!menu.hidden && !document.hidden && !motion.matches) id = requestAnimationFrame(draw)
  }
  new MutationObserver(toggle).observe(menu, { attributes: true, attributeFilter: ['hidden'] })
  motion.addEventListener('change', toggle)
  document.addEventListener('visibilitychange', toggle)
  toggle()
}
