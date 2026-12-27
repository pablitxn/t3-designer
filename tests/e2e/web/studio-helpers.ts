import { expect, type Page } from '@playwright/test'

export const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
export const placed = (page: Page) => page.getByRole('combobox', { name: /^Objetos colocados/ })

export async function dismissTools(page: Page) {
  const close = page.locator('.toolsPanel .dialoghead button')
  if (await close.isVisible()) await close.click()
  const clear = action(page, 'Deseleccionar')
  if (await clear.isVisible()) await clear.click()
}

export async function inspectItem(page: Page, id: string) {
  await expect(page.locator('.studioGrid')).toBeVisible()
  if (!await placed(page).isVisible()) {
    await dismissTools(page)
    await action(page, 'Muebles').click()
    await page.locator('.furniturePanel button.row').first().click()
  }
  await placed(page).selectOption(id)
}

export async function openLayouts(page: Page) {
  await expect(page.locator('.project-studio')).toBeVisible()
  if (await page.locator('.layoutList').isVisible()) return
  // A planning trial can finish while the lazy 3D module is still loading.
  // Wait for that view before checking its controls and keep the selection.
  await expect(page.locator('.studioGrid, .infoTitle')).toBeVisible()
  if (await page.locator('.infoTitle').isVisible()) await page.locator('.infoTitle button').click()
  else {
    if (!await page.locator('.rail').isVisible()) await page.locator('.toolsPanel .dialoghead button').click()
    await page.getByRole('button', { name: /^Distribuciones ·/ }).click()
  }
  await expect(page.getByLabel('Variantes del departamento')).toBeVisible()
}

export async function currentLayout(page: Page) {
  await openLayouts(page)
  const id = await page.locator('.layoutPick[aria-pressed=true]').getAttribute('data-layout-id')
  if (!id) throw new Error('No current layout')
  await page.keyboard.press('Escape')
  return id
}

export async function selectLayout(page: Page, id: string) {
  await openLayouts(page)
  await page.locator(`.layoutPick[data-layout-id="${id}"]`).click()
  await expect(page.locator('.layoutList')).toHaveCount(0)
}

export async function duplicateLayout(page: Page, name: string) {
  await openLayouts(page)
  await action(page, 'Guardar como nueva distribución').click()
  await page.getByLabel('Nombre de la copia').fill(name)
  await action(page, 'Crear distribución').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
}

export async function openPartitions(page: Page) {
  await dismissTools(page)
  await action(page, 'Opciones de vista').click()
  await page.getByRole('button', { name: /^Tabiques/ }).click()
  await expect(page.locator('.partition-form')).toBeVisible()
}

export async function openCustomizationSection(page: Page, title: string) {
  await expect(page.locator('.studioGrid')).toBeVisible()
  await dismissTools(page)
  const panel = title === 'Paredes y pisos' ? 'Acabados' : title === 'Puertas y ventanas' ? 'Aberturas' : 'Luz'
  await action(page, panel).click()
  if (panel === 'Acabados' || title === 'Iluminación') await page.locator('.toolsPanel .extra-options > summary').click()
  if (panel === 'Acabados') await page.getByRole('combobox', { name: 'Piso del ambiente', exact: true }).selectOption('')
}

export async function projectTools(page: Page) {
  await action(page, 'Más herramientas').click()
  await action(page, 'Herramientas del proyecto').click()
}

export async function projectDetails(page: Page) {
  await action(page, 'Más herramientas').click()
  await page.getByRole('button', { name: /^Detalles del proyecto/ }).click()
}

export async function assertNotes(page: Page, expected: string, viewer = false) {
  await projectDetails(page)
  const notes = page.getByLabel(/^Notas del proyecto/)
  await expect(notes).toHaveValue(expected)
  if (viewer) await expect(notes).toHaveAttribute('readonly', '')
  await page.keyboard.press('Escape')
}

export async function currentVariant(page: Page) {
  await openLayouts(page)
  const id = await page.getByLabel('Variantes del departamento').inputValue()
  await page.keyboard.press('Escape')
  return id
}

export async function copyVariant(page: Page, name: string) {
  await openLayouts(page)
  await action(page, 'Duplicar variante').click()
  await page.getByLabel('Nombre de la copia').fill(name)
  await action(page, 'Duplicar variante').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
}

export async function showBuilding(page: Page) {
  await action(page, 'Info').click()
  await action(page, 'Sol y energía').click()
  await action(page, 'Edificio y entorno').click()
}
