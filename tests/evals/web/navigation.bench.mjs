// Run from apps/web against a production build. Use a fresh browser context per sample.
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const [directory = 'dist', runs = '5', mode = 'metal', comparison] = process.argv.slice(2)
const options = {
  metal: { channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] },
  software: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  fallback: { args: ['--disable-webgl'] },
}
if (!Object.hasOwn(options, mode) || !Number.isInteger(+runs) || +runs < 1) throw Error('Expected [dist] [runs] [metal|software|fallback]')
const servers = []
let browser
const viewport = { width: 1440, height: 900 }
const routes = {
  building: ['.building-scene-surface', 'Building and sun'], apartment: ['.scene-surface', 'Apartment'],
  walkthrough: ['.walk-stage', 'Walkthrough'], documentation: ['.dossier-content', 'Property details'], assets: ['.public-asset-gallery', 'Objects'],
}
const median = values => {
  const sorted = values.toSorted((a, b) => a - b)
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2
}

try {
  for (const dir of [directory, comparison].filter(Boolean)) {
    const server = await preview({
      configFile: false, build: { outDir: resolve(dir) }, preview: { host: '127.0.0.1', port: 0 },
    })
    servers.push({ dir, server, samples: [] })
  }
  browser = await chromium.launch(options[mode])
  // Alternate which build runs first to distribute warm-up and OS load.
  for (let i = 0; i < +runs; i++) for (const { dir, server, samples } of i % 2 ? servers.toReversed() : servers) {
    const page = await browser.newPage({ viewport, locale: 'en-US', deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    // Hold the solar study constant without mocking the high-resolution timer,
    // animation frames or Chromium resource timing entries.
    await page.addInitScript(() => {
      const NativeDate = Date
      const fixed = NativeDate.parse('2026-12-12T13:00:00Z')
      window.Date = class extends NativeDate {
        constructor(...args) { if (args.length) super(...args); else super(fixed) }
        static now() { return fixed }
      }
    })
    await page.addInitScript(() => {
      // Count submitted draws without forcing synchronous GPU readback.
      let counts = new WeakMap(), visible = new WeakSet()
      const offscreen = new WeakSet()
      window.resetDraws = () => { counts = new WeakMap(); visible = new WeakSet() }
      window.draws = canvas => counts.get(canvas) ?? 0
      window.drawn = canvas => visible.has(canvas)
      const bind = WebGL2RenderingContext.prototype.bindFramebuffer
      WebGL2RenderingContext.prototype.bindFramebuffer = function (target, framebuffer) {
        if (target !== this.READ_FRAMEBUFFER) {
          if (framebuffer) offscreen.add(this)
          else offscreen.delete(this)
        }
        return bind.call(this, target, framebuffer)
      }
      for (const method of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
        const original = WebGL2RenderingContext.prototype[method]
        WebGL2RenderingContext.prototype[method] = function (...args) {
          counts.set(this.canvas, window.draws(this.canvas) + 1)
          if (!offscreen.has(this)) visible.add(this.canvas)
          return original.apply(this, args)
        }
      }
    })
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
    const sample = {}
    for (const route of ['building', 'apartment', 'walkthrough', 'documentation', 'assets', 'building', 'apartment']) {
      const first = !Object.keys(sample).length
      const key = first ? 'initial' : route === 'apartment' && sample.apartment ? 'returnApartment' : route
      const [selector, label] = routes[route]
      const webgl = mode !== 'fallback' && ['building', 'apartment', 'walkthrough'].includes(route)
      const times = await page.evaluate(async ({ first, selector, label, webgl }) => {
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
        const start = first ? 0 : performance.now()
        if (!first) {
          window.resetDraws()
          document.querySelector(`.workspace-switcher button[aria-label="${label}"]`).click()
        }
        let ui
        while (performance.now() - start < 30000) {
          await frame()
          const root = document.querySelector(selector)
          if (!root?.getClientRects().length) continue
          ui ??= performance.now() - start
          if (webgl && !window.drawn(root.querySelector('canvas'))) continue
          await frame()
          return { ui, frame: performance.now() - start }
        }
        throw Error('No visible content at ' + selector)
      }, { first, selector, label, webgl })
      sample[key + 'UI'] = Math.round(times.ui)
      sample[key] = Math.round(times.frame)
      if (process.env.VERBOSE) console.error(key, sample[key + 'UI'], sample[key])
      if (!webgl) continue
      if (!['initial', 'apartment'].includes(key)) continue
      await page.waitForLoadState('networkidle')
      const canvas = page.locator(selector + ' canvas')
      if (first && !i) console.log({ viewport, browser: browser.version(), renderer: await canvas.evaluate(el => {
        const gl = el.getContext('webgl2')
        return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
      }) })
      // Let pending models and the initial view settle before moving the camera.
      await page.waitForTimeout(800)
      const { intervals, calls } = await canvas.evaluate(async el => {
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
        const intervals = [], calls = []
        let last = performance.now(), count = window.draws(el)
        for (let i = 0; i < 40; i++) {
          el.dispatchEvent(new WheelEvent('wheel', { deltaY: i < 20 ? -4 : 4, cancelable: true, bubbles: true }))
          await frame()
          const now = performance.now(), next = window.draws(el)
          if (i >= 5 && next > count) { intervals.push(now - last); calls.push(next - count) }
          if (next > count) last = now
          count = next
        }
        return { intervals, calls }
      })
      if (calls.length < 25) throw Error('Too few frames during camera motion')
      sample[route + 'Draws'] = median(calls)
      sample[route + 'MeanMs'] = +(intervals.reduce((sum, n) => sum + n, 0) / intervals.length).toFixed(2)
      sample[route + 'P95Ms'] = +intervals.toSorted((a,b) => a-b)[Math.ceil(.95 * intervals.length) - 1].toFixed(2)
    }
    await page.close()
    if (errors.length) throw Error(errors.join('\n'))
    // Sum within each visit before computing medians. UI appearance and the
    // first submitted scene frame are different milestones.
    const switches = ['apartment', 'walkthrough', 'documentation', 'assets', 'building']
    sample.fiveSwitchesUI = switches.reduce((sum, key) => sum + sample[key + 'UI'], 0)
    sample.fiveSwitches = switches.reduce((sum, key) => sum + sample[key], 0)
    sample.bothRevisits = sample.building + sample.returnApartment
    samples.push(sample)
    console.log(dir, JSON.stringify(sample))
  }
  for (const { dir, samples } of servers) {
    console.log('median', dir, JSON.stringify(Object.fromEntries(Object.keys(samples[0]).map(k => [k, median(samples.map(sample => sample[k]))]))))
  }
} finally {
  await browser?.close()
  for (const { server } of servers) await server.close()
}
