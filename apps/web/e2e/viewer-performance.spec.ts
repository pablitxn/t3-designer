import { expect, test } from '@playwright/test'
import type { RootStore } from '@react-three/fiber'
import type { DirectionalLight } from 'three'

const channel = process.env.T3_PLAYWRIGHT_CHANNEL
test.use({
  locale: 'en-GB', viewport: { width: 1060, height: 720 },
  launchOptions: {
    channel,
    executablePath: process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH,
    args: channel ? ['--enable-webgl', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
})

test('public orbit reuses shadows and a short visit preserves the paused renderer', { tag: '@webgl' }, async ({ page }) => {
  test.setTimeout(150_000)
  // Vite may serve more than 250 modules before the viewer lazy-loads.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(4000))
  await page.goto('/#apartment')
  const canvas = page.locator('.scene-surface canvas')
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  const viewer = await canvas.evaluateHandle(async element => {
    const modules = performance.getEntriesByType('resource').filter(entry => entry.name.includes('/@react-three_fiber.js'))
    const roots = await Promise.all(modules.map(async entry => (await import(entry.name))._roots))
    const active = () => roots.find(group => group.has(element))?.get(element)?.store
    const start = performance.now()
    while (!active()) {
      if (performance.now() - start > 15_000) throw Error('Missing active R3F root')
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    const store: RootStore = active()
    const light = () => store.getState().scene.children.find(child => child.type === 'DirectionalLight') as DirectionalLight | undefined
    return { store, light, element }
  })
  await expect.poll(() => viewer.evaluate(({ light }) => light()?.shadow.map?.width), { timeout: 45_000 }).toBe(4096)
  await page.waitForLoadState('networkidle')
  await expect.poll(() => viewer.evaluate(({ store }) => store.getState().internal.frames), { timeout: 30_000 }).toBe(0)
  const capture = await viewer.evaluateHandle(({ store, light }) => {
    const { gl, camera } = store.getState()
    const shadow = light()!.shadow
    const update = shadow.updateMatrices.bind(shadow)
    const counts = { bakes: 0 }
    shadow.updateMatrices = (...args) => { counts.bakes++; update(...args) }
    return { gl, counts, camera, before: camera.position.clone() }
  })
  await canvas.dispatchEvent('wheel', { deltaY: -10, bubbles: true, cancelable: true })
  await expect.poll(() => capture.evaluate(({ camera, before }) => camera.position.equals(before))).toBe(false)
  expect(await capture.evaluate(({ gl, counts }) => [gl.shadowMap.enabled, gl.shadowMap.autoUpdate, counts.bakes])).toEqual([true, false, 0])
  await page.locator('.demo-lamp').click()
  await expect.poll(() => capture.evaluate(({ counts }) => counts.bakes), { timeout: 20_000 }).toBeGreaterThan(0)

  const nav = page.locator('.workspace-switcher button')
  await nav.nth(4).click()
  await expect(page.locator('.public-asset-gallery')).toBeVisible()
  await expect(canvas).toHaveCount(0)
  const retain = await page.evaluate(() => {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    return matchMedia('(pointer: fine)').matches && (!memory || memory > 4)
  })
  if (retain) await expect.poll(() => viewer.evaluate(({ store }) => store.getState().frameloop)).toBe('never')
  await nav.first().click()
  await expect(canvas).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.demo-lamp')).toHaveAttribute('aria-pressed', 'true')
  expect(await viewer.evaluate(({ element }) => element.isConnected)).toBe(retain)
  if (retain) await expect.poll(() => viewer.evaluate(({ store }) => store.getState().frameloop)).toBe('demand')
})
