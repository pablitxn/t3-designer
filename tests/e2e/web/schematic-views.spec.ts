import { expect, test } from '@playwright/test'
import { selectArrangementObject } from './arrangement-helpers'

test.use({ locale: 'en-GB' })

test('the schematic building zooms with the keyboard and resets without losing layers', async ({ page }) => {
  await page.goto('/#building')
  const drawing = page.getByRole('img', { name: 'Schematic view' })
  const neighbors = page.getByRole('checkbox', { name: 'Nearby buildings', exact: true })
  await neighbors.uncheck()
  await expect(drawing).toBeVisible()
  const width = () => drawing.evaluate(node => (node as SVGSVGElement).viewBox.baseVal.width)
  const start = await width()
  await drawing.press('=')
  await expect.poll(width).toBeLessThan(start)
  await drawing.press('0')
  await expect.poll(width).toBeCloseTo(start)
  await expect(neighbors).not.toBeChecked()
})

test('Escape cancels a furniture drag on the plan without writing a placement', async ({ page }) => {
  await page.goto('/#apartment')
  await page.getByRole('button', { name: 'Floor plan', exact: true }).click()
  await page.getByRole('button', { name: 'Rearrange furniture', exact: true }).click()
  await selectArrangementObject(page, 'living-table')
  await page.keyboard.press('Escape')
  const plan = page.getByRole('img', { name: 'Schematic plan' })
  const object = plan.locator('.movable-fixture[data-selected=true]')
  await expect(object).toHaveCount(1)
  const stored = () => page.evaluate(() => localStorage.getItem('t3-designer.demo-layout.v1'))
  const before = await stored()
  await object.hover()
  await page.mouse.down()
  const box = (await object.boundingBox())!
  await page.mouse.move(box.x + box.width / 2 + 25, box.y + box.height / 2, { steps: 4 })
  await expect(object).toHaveAttribute('transform', /translate/)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(object).not.toHaveAttribute('transform')
  await plan.click({ button: 'right', position: { x: 70, y: 180 } })
  await expect(page.locator('.arrangement-selection-toolbar')).toBeVisible()
  expect(await stored()).toBe(before)
})
