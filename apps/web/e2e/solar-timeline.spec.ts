import { expect, test, type Page } from '@playwright/test'

test.use({ locale: 'en-GB' })

const preference = 't3-designer.solar-timeline'
const designs = { Classic: 'original', Compact: 'compact', 'Sun arc': 'arc', Moments: 'moments' } as const

async function chooseDesign(page: Page, name: keyof typeof designs) {
  const options = page.getByRole('group', { name: 'Solar control', exact: true })
  await page.locator('.user-options-trigger').click()
  const choice = options.getByRole('radio', { name, exact: true })
  await choice.click()
  await expect(choice).toBeChecked()
  await expect(options).toBeVisible()
  await expect(page.locator('.studio-timeline')).toHaveAttribute('data-design', designs[name])
  await page.keyboard.press('Escape')
  await expect(options).toBeHidden()
}

test('user options switch all four solar controls without resetting the study', async ({ page }) => {
  await page.setViewportSize({ width: 625, height: 926 })
  await page.goto('/#building')
  const timeline = page.locator('.studio-timeline')
  const date = timeline.locator('input[type=date]')
  const slider = timeline.getByRole('slider')
  await expect(timeline).toHaveAttribute('data-design', 'original')
  await date.fill('2026-12-12')
  await chooseDesign(page, 'Compact')
  await slider.press('Home')
  await expect(timeline.locator('time')).toContainText('00:00')
  await chooseDesign(page, 'Sun arc')
  await expect(slider).toHaveValue('0')
  await timeline.getByRole('button', { name: /Sunrise/ }).click()
  const sunrise = Number(await slider.inputValue())
  expect(sunrise).toBeGreaterThan(0)
  await chooseDesign(page, 'Moments')
  await expect(slider).toHaveCount(0)
  await expect(date).toHaveValue('2026-12-12')
  await timeline.getByRole('button', { name: '+15 min', exact: true }).click()
  await page.getByRole('button', { name: 'Apartment', exact: true }).click()
  await expect(page.locator('.apartment-viewport .studio-timeline')).toHaveAttribute('data-design', 'moments')
  await chooseDesign(page, 'Classic')
  await expect(slider).toHaveValue(String(sunrise + 15))
  await expect(date).toHaveValue('2026-12-12')
})

test('the saved design survives reload, syncs across tabs and falls back to Classic on invalid data', async ({ page, context }) => {
  await page.goto('/#building')
  await chooseDesign(page, 'Sun arc')
  expect(await page.evaluate(key => localStorage.getItem(key), preference)).toBe('arc')
  await page.reload()
  const timeline = page.locator('.studio-timeline')
  await expect(timeline).toHaveAttribute('data-design', 'arc')
  const other = await context.newPage()
  await other.goto('/#apartment')
  await expect(other.locator('.studio-timeline')).toHaveAttribute('data-design', 'arc')
  await chooseDesign(other, 'Compact')
  await expect(timeline).toHaveAttribute('data-design', 'compact')
  await other.evaluate(key => localStorage.setItem(key, 'unsupported'), preference)
  await expect(timeline).toHaveAttribute('data-design', 'original')
  await page.reload()
  await expect(timeline).toHaveAttribute('data-design', 'original')
})

test('a blocked preference store still allows a solar control change for this session', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Blocked', 'SecurityError') },
    })
  })
  await page.goto('/#building')
  const timeline = page.locator('.studio-timeline')
  await expect(timeline).toHaveAttribute('data-design', 'original')
  await chooseDesign(page, 'Compact')
  await page.getByRole('button', { name: 'Apartment', exact: true }).click()
  await expect(page.locator('.apartment-viewport .studio-timeline')).toHaveAttribute('data-design', 'compact')
  await page.reload()
  await expect(timeline).toHaveAttribute('data-design', 'original')
  expect(errors).toEqual([])
})

test('the timeline follows the local day and shares its time with the apartment', async ({ page }) => {
  await page.goto('/#building')
  const timeline = page.locator('.studio-timeline')
  const date = timeline.locator('input[type=date]')
  const scrubber = timeline.getByRole('slider')
  const sunrise = timeline.getByRole('button', { name: /Sunrise/ })
  await date.fill('2026-12-21')
  const winter = await sunrise.getAttribute('aria-label')
  await date.fill('2026-06-21')
  await expect(sunrise).not.toHaveAttribute('aria-label', winter!)
  await scrubber.press('Home')
  await expect(page.locator('.building-viewport')).toHaveClass(/is-night/)
  await sunrise.click()
  const clock = (await sunrise.getAttribute('aria-label'))!.split(' · ')[1]
  await expect(timeline.locator('time')).toContainText(clock)
  const minute = Number(await scrubber.inputValue())
  await scrubber.press('ArrowRight')
  await expect(scrubber).toHaveValue(String(minute + 1))
  const play = timeline.locator('.timeline-play')
  await play.click()
  await expect(scrubber).not.toHaveValue(String(minute + 1))
  await scrubber.press('End')
  await expect(play).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Apartment', exact: true }).click()
  await expect(page.locator('.apartment-viewport')).toHaveClass(/is-night/)
  await expect(date).toHaveValue('2026-06-21')
  await expect(scrubber).toHaveValue('1439')
})

test('compact scene tools remain usable when resizing with the layers collapsed', async ({ page }) => {
  await page.goto('/#building')
  const neighbors = page.getByRole('checkbox', { name: 'Nearby buildings', exact: true })
  const toggle = page.locator('.layer-toggle')
  await toggle.click()
  await expect(neighbors).toBeHidden()
  await page.setViewportSize({ width: 320, height: 568 })
  await neighbors.uncheck()
  await expect(neighbors).not.toBeChecked()
  await page.locator('.studio-timeline').getByRole('button', { name: /Sunset/ }).click()
  for (const button of await page.locator('.workspace-switcher button, .viewer-toolbar button').all()) {
    await expect(button).toBeInViewport({ ratio: 1 })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(neighbors).not.toBeChecked()
})
