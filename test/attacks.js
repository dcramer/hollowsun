// Record the field manual at its authored slow playback speed, independent
// of GPU throughput. Each frame is drawn by the game's actual renderer.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { start } from '../server/index.js'

const dir = process.env.CAPTURE_DIR || '/tmp/hollow-attacks'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  channel: 'chromium',
  headless: true,
  args: [
    ...(process.env.DISPLAY && process.platform === 'linux' ? ['--ozone-platform=x11'] : []),
    ...(process.env.WEBGL_TEST_GPU
      ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl']
      : ['--enable-unsafe-swiftshader']),
  ],
})
const server = start(0, '127.0.0.1')
await once(server, 'listening')
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 200))
  })
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (fn.name !== 'frame') return raf(fn)
      window.tick ??= performance.now()
      window.drawFrame = () => fn((window.tick += 1000 / 30))
      return 1
    }
  })
  await page.goto('http://127.0.0.1:' + server.address().port + '/inspect.html#skitter')
  await page.waitForFunction(() => window.drawFrame != null, undefined, { polling: 100, timeout: 90000 })
  let image = 0
  for (let k = 0; k < 5; k++) {
    const name = await page.evaluate((index) => {
      const button = document.querySelector('[data-index="' + index + '"]')
      button.click()
      for (let i = 0; i < 8; i++) window.drawFrame()
      const motion = document.querySelector('#motion')
      for (let j = 0; j < 3; j++) motion.click()
      return motion.textContent
    }, k)
    assert.equal(name, 'Attack')
    for (let j = 0; j < 78; j++) {
      // Turn the model during recovery so the second pass shows the
      // opposite side in profile. Use the same drag as the manual.
      if (j === 22) {
        await page.mouse.move(500, 360)
        await page.mouse.down()
      }
      if (j >= 22 && j < 39) await page.mouse.move(500 + 100 * (1 - Math.cos(((j - 21) * Math.PI) / 17)), 360)
      if (j === 38) await page.mouse.up()
      await page.evaluate(() => window.drawFrame())
      if (!process.env.REEL && j !== 7 && j !== 46) continue
      await page.screenshot({ path: dir + '/' + String(image++).padStart(4, '0') + '.jpg', quality: 95 })
    }
    assert.deepEqual(errors, [])
    console.log('Checked', page.url(), image)
  }
} finally {
  await browser.close()
  server.close()
}
