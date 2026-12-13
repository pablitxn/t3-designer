import { expect, test } from '@playwright/test'

const channel = process.env.T3_PLAYWRIGHT_CHANNEL
test.use({
  locale: 'en-GB', viewport: { width: 720, height: 640 }, hasTouch: true,
  launchOptions: {
    channel,
    executablePath: process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH,
    args: channel ? ['--enable-webgl'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  },
})

test('an active walkthrough rests between inputs and resumes from keyboard and overlay controls', { tag: '@webgl' }, async ({ page }) => {
  test.setTimeout(process.env.CI ? 240_000 : 120_000)
  const rendered = expect.configure({ timeout: 30_000 })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/#walkthrough')
  const visit = page.getByTestId('walkthrough')
  const map = visit.locator('.walk-map')
  const pose = map.locator(':scope > g')
  await rendered(pose).toBeVisible()

  // Count actual WebGL clears on the live canvas, independently from the
  // browser's animation callbacks and the lower-frequency minimap updates.
  const probe = await visit.locator('canvas').evaluateHandle(element => {
    const gl = (element as HTMLCanvasElement).getContext('webgl2')!
    const clear = gl.clear.bind(gl)
    let draws = 0
    gl.clear = mask => { if (mask & gl.COLOR_BUFFER_BIT) draws++; clear(mask) }
    return () => draws
  })
  const count = () => probe.evaluate(read => read())
  async function rest() {
    await rendered.poll(() => probe.evaluate(async read => {
      const before = read()
      for (let frame = 0; frame < 8; frame++) await new Promise<number>(resolve => requestAnimationFrame(resolve))
      return read() - before
    })).toBe(0)
    await expect(visit).toHaveAttribute('data-active', 'true')
    return count()
  }

  await visit.getByRole('button', { name: 'Enter the apartment' }).tap()
  await rendered.poll(count).toBeGreaterThan(0)
  const initial = await rest()
  await page.keyboard.down('c')
  await rendered.poll(async () => Number(await map.getAttribute('data-eye-height'))).toBeCloseTo(.95, 2)
  const crouched = await rest()
  expect(crouched).toBeGreaterThan(initial)
  await page.keyboard.up('c')
  await rendered.poll(async () => Number(await map.getAttribute('data-eye-height'))).toBeCloseTo(1.65, 2)
  const standing = await rest()
  expect(standing).toBeGreaterThan(crouched)

  const origin = await pose.getAttribute('transform')
  await visit.getByRole('button', { name: 'Turn left' }).focus()
  await page.keyboard.down('Enter')
  await rendered.poll(() => pose.getAttribute('transform')).not.toBe(origin)
  await page.keyboard.up('Enter')
  expect(await rest()).toBeGreaterThan(standing)
  expect(errors).toEqual([])
})
