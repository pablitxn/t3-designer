import { expect, test } from '@playwright/test'

// Match the exact module in the dev server and the hashed production script.
const modelModule = /\/AssetModelPreview(?:\.tsx|-[\w-]+\.js)(?:\?.*)?$/
const apartmentModule = /\/ApartmentExplorer(?:\.tsx|-[\w-]+\.js)(?:\?.*)?$/

test('focusing the model tab warms only the viewer and leaves the image in place', async ({ page }) => {
  const requests: string[] = []
  const errors: string[] = []
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/#assets')
  const preview = page.locator('.public-asset-gallery .workshop-preview')
  const model = page.locator('.public-asset-gallery .workshop-preview-tabs button').last()
  await expect(preview.locator('img')).toBeVisible()
  const imports = () => requests.filter(url => modelModule.test(url))
  expect(imports()).toHaveLength(0)
  await model.focus()
  await expect.poll(imports).toHaveLength(1)
  await expect(preview.locator('img')).toBeVisible()
  expect(requests.some(url => url.endsWith('.glb'))).toBe(false)
  await model.click()
  await expect(preview.locator('.workshop-canvas-message:not([role="status"])')).toBeVisible()
  expect(imports()).toHaveLength(1)
  expect(errors).toEqual([])
})

test('late workspace imports cannot replace a newer route or mount a hidden scene', async ({ page }) => {
  const requests: string[] = []
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route(apartmentModule, async route => {
    await blocked
    await route.continue()
  })
  await page.goto('/#documentation')
  await expect(page.locator('.dossier-hero')).toBeVisible()
  expect(requests.some(url => /ApartmentExplorer|BuildingExplorer|PrivateApp/.test(url))).toBe(false)
  const tabs = page.locator('.workspace-switcher button')
  const response = page.waitForResponse(apartmentModule)
  try {
    await Promise.all([page.waitForRequest(apartmentModule), tabs.first().focus()])
    await expect(page.locator('.dossier-hero')).toBeVisible()
    await tabs.first().click()
    await expect(page.locator('.workspace-loading')).toBeVisible()
    await tabs.last().click()
    await expect(page.locator('.public-asset-gallery')).toBeVisible()
  } finally {
    release()
  }
  await (await response).finished()
  await expect(page.locator('.public-asset-gallery')).toBeVisible()
  await expect(page.locator('.apartment-viewer')).toHaveCount(0)
  await page.goBack()
  await expect(page.locator('.apartment-viewer')).toBeVisible()
  await page.goForward()
  await expect(page.locator('.public-asset-gallery')).toBeVisible()
  await expect(page.locator('.apartment-viewer')).toHaveCount(0)
  expect(requests.filter(url => apartmentModule.test(url))).toHaveLength(1)
  expect(requests.filter(url => url.startsWith('/api/'))).toEqual(['/api/me'])
  expect(errors).toEqual([])
})
