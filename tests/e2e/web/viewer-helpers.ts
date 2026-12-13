import { expect, type Page } from '@playwright/test'

export async function openSolarControls(page: Page) {
  if (await page.locator('#solar-date').isVisible()) return
  if (page.url().endsWith('#building')) {
    const controls = page.locator('.studio-solar-controls')
    if (!await controls.isVisible()) {
      await page.getByRole('button', { name: /^(Show controls|Mostrar controles|Afficher les réglages)$/ }).click()
    }
    // The energy study survives reload with its solar details collapsed.
    await expect(controls).toBeVisible()
    if (await controls.getAttribute('open') === null) await controls.locator('summary').click()
  } else {
    await page.getByRole('button', { name: /^(Date and sun path|Fecha y recorrido solar|Date et course du soleil)$/ }).click()
  }
  await expect(page.locator('#solar-date')).toBeVisible()
}

export async function openApartmentDetails(page: Page) {
  if (await page.locator('.apartment-viewer-layers').isVisible()) return
  await page.getByRole('button', { name: /^(View layers|Capas de la vista|Calques de la vue)$/ }).click()
  await expect(page.locator('.apartment-viewer-layers')).toBeVisible()
}
