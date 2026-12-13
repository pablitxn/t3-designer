import { expect, test } from '@playwright/test'
import { publicAssets } from '../../../apps/web/src/data/public-assets'

const variants = [
  { locale: 'en-US', title: 'Furniture and decor', library: 'Available objects', review: 'Review DYVLINGE', versions: 'Version history', create: '+ Create an object' },
  { locale: 'fr-FR', title: 'Meubles et décoration', library: 'Objets disponibles', review: 'Examiner DYVLINGE', versions: 'Historique des versions', create: '+ Créer un objet' },
] as const

test.describe('mobile category filters', () => {
  test.use({ locale: 'en-US', viewport: { width: 390, height: 844 } })
  test('switching to rugs updates the revision and shows the footprint from above', async ({ page }) => {
    await page.goto('/#assets')
    const filters = page.getByRole('radiogroup', { name: 'Object type' })
    const all = filters.getByRole('radio', { name: 'All', exact: true })
    const dimensions = page.locator('.public-dimensions span')
    const version = page.locator('#public-asset-version')
    await expect(all).toBeChecked()
    await version.selectOption('strandmon-v1')
    await filters.getByRole('radio', { name: 'Rugs' }).check()
    await expect(page.locator('.public-gallery-grid .workshop-card-title')).toHaveText(['ELSYSTEM', 'LOHALS'])
    await expect(version).toHaveValue('elsystem-v1')
    await page.getByRole('button', { name: 'Top view', exact: true }).click()
    await expect(page.locator('.workshop-preview img')).toHaveAttribute('src', '/demo-assets/elsystem-v1/front.png')
    await expect(dimensions).toHaveText(['133 cm', '195 cm'])
    await page.getByRole('button', { name: 'Side', exact: true }).click()
    await expect(dimensions).toHaveText(['195 cm', '0.7 cm'])
    await all.check()
    await expect(page.locator('.public-gallery-grid .workshop-card')).toHaveCount(publicAssets.length)
    await expect(version).toHaveValue('elsystem-v1')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
})

for (const variant of variants) {
  test.describe(variant.locale, () => {
    test.use({ locale: variant.locale, viewport: { width: 390, height: 844 } })
    test('the public version selector is localized and usable on a narrow screen', async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto('/#assets')
      await expect(page.getByRole('heading', { name: variant.title })).toBeVisible()
      await expect(page.getByRole('heading', { name: variant.library })).toBeVisible()
      await expect(page.getByRole('link', { name: variant.create })).toHaveAttribute('href', '/app/assets')
      await page.getByRole('button', { name: variant.review }).click()
      const version = page.getByRole('combobox', { name: variant.versions })
      await expect(version.locator('option')).toHaveCount(3)
      await version.selectOption('dyvlinge-v1')
      await expect(page.locator('.workshop-preview img')).toHaveAttribute('src', '/demo-assets/dyvlinge-v1/preview.png')
      await expect(page.locator('.workshop-preview img')).toHaveJSProperty('naturalWidth', 512)
      await expect(page.locator('.public-gallery-evidence-date')).toContainText(/oct(?:ober|obre)/i)
      await page.getByRole('button', { name: /KALLAX/ }).click()
      await expect(page.locator('.workshop-specs')).toContainText(/76[.,]5 × 76[.,]5 × 39[.,]0 cm/)
      await page.getByRole('button', { name: /EKRAR/ }).click()
      await expect(version.locator('option')).toHaveCount(2)
      await expect(page.locator('.workshop-preview img')).toHaveAttribute('src', '/demo-assets/ekrar-v2/preview.png')
      await version.selectOption('ekrar-v1')
      await expect(page.locator('.workshop-preview img')).toHaveAttribute('src', '/demo-assets/ekrar-v1/preview.png')
      await expect(page.locator('.public-gallery-evidence-date')).toContainText(/d[eé]c(?:ember|embre)/i)
      await expect(page.locator('.workshop-source-link')).toHaveAttribute('href', 'https://www.ikea.com/es/es/p/ekrar-perchero-blanco-10415594/')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await expect(page.locator('.public-asset-gallery')).not.toContainText(/publicDemo\.|\{\{/)
      expect(errors).toEqual([])
    })
  })
}
