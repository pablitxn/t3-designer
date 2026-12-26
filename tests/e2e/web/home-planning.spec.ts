import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { HomePlanSchema, ProjectSnapshotSchema, type HomePlan, type PlanItem } from '@t3-designer/scene-schema'
import type { Project } from '../../../apps/web/src/private/api'

test.use({ locale: 'es-AR' })

const id = '97c11d27-0e22-449f-96d0-44c96777e572'
const api = '/api/projects/' + id
const projectUrl = '/app/projects/' + id
const template = ProjectSnapshotSchema.parse(JSON.parse(readFileSync(new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8')))
const example: PlanItem = {
  id: 'cabinet-a', name: 'Alacena de roble', room: 'Cocina', category: 'furniture', status: 'wish',
  quantityMillis: 1000, unit: 'each', unitCents: 32000, spentCents: null, supplier: 'Taller del Sur',
  notes: '', link: '', model: null,
}
const plan = (...items: PlanItem[]): HomePlan => ({ currency: 'EUR', limitCents: null, items })

async function open(page: Page, initial: Partial<Project> = {}, inDesign = false) {
  const name = 'Proyecto de prueba'
  let saved: Project = {
    id, name, notes: '', ownerId: 'owner', role: 'owner', revision: 1,
    createdAt: '2026-12-01', updatedAt: '2026-12-01', scene: { ...template, project: { id, name } }, ...initial,
  }
  const writes: number[] = []
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: { id: 'owner', role: 'user', name: 'Design team', email: 'test@example.test' } } })
    if (path === '/api/projects') return route.fulfill({ json: { projects: [saved] } })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (path === api + '/members') return route.fulfill({ json: { members: [] } })
    if (path === api) {
      if (request.method() === 'PUT') {
        const body = request.postDataJSON()
        writes.push(body.revision)
        if (body.revision !== saved.revision) return route.fulfill({ status: 409, json: { error: 'Conflict' } })
        const scene = body.scene ? ProjectSnapshotSchema.parse(body.scene) : saved.scene
        saved = { ...saved, revision: saved.revision + 1, planning: HomePlanSchema.parse(body.planning), scene }
      }
      return route.fulfill({ json: { project: saved } })
    }
    return route.fulfill({ status: 404, json: { error: 'Unexpected test request' } })
  })
  await page.goto(projectUrl + (inDesign ? '' : '#planning'))
  await expect(page.getByRole('button', { name: 'Planificación', exact: true })).toBeVisible()
  return {
    saved: () => saved, writes, errors,
    remoteChange: (changes: Partial<Project>) => { saved = { ...saved, ...changes, revision: saved.revision + 1 } },
  }
}

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog')
const select = (page: Page, name: string) => dialog(page).getByRole('combobox', { name, exact: true })
const apply = (page: Page, name = 'Aplicar') => dialog(page).getByRole('button', { name, exact: true }).click()
const save = async (page: Page) => {
  await action(page, 'Guardar cambios').click()
  await expect(page.getByText('Cambios guardados.', { exact: true })).toBeVisible()
}

test('AC-01 · plan a renovation without a scene and filter, edit, save and remove purchases on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const server = await open(page, { scene: null })
  const items = [
    ['Remodelación de la cocina', 'renovation'], ['Puerta corrediza', 'doors'], ['Ventana', 'windows'],
    ['Pintura', 'paint'], ['Mesa', 'furniture'], ['Heladera', 'appliances'], ['Instalación', 'services'],
  ]
  for (const [name, category] of items) {
    await action(page, 'Agregar').click()
    await dialog(page).getByLabel('Concepto', { exact: true }).fill(name)
    await select(page, 'Rubro').selectOption(category)
    await dialog(page).getByLabel('Ambiente').fill(category === 'doors' ? 'Baño' : 'Cocina')
    await apply(page, 'Agregar')
  }
  await action(page, 'Instalación').click()
  const quantity = dialog(page).getByLabel('Cantidad')
  await quantity.fill('0')
  await apply(page)
  await expect(quantity).toBeFocused()
  await expect(quantity).toHaveAccessibleDescription(/mayor que cero/)
  await expect(dialog(page).getByRole('alert')).toBeInViewport()
  await quantity.fill('1')
  const price = dialog(page).getByLabel('Precio unitario (EUR)')
  await price.fill('1.000,00')
  await apply(page)
  await expect(price).toBeFocused()
  await expect(price).toHaveAccessibleDescription(/dos decimales/)
  await price.fill('1000,00')
  await dialog(page).getByLabel('Proveedor').fill('Eléctrica Sur')
  await dialog(page).getByLabel('Enlace').fill('javascript:alert(1)')
  await apply(page)
  await expect(dialog(page).getByRole('alert')).toContainText('http')
  await expect(dialog(page).getByRole('alert')).toBeInViewport()
  await dialog(page).getByLabel('Enlace').fill('https://example.test/obra')
  await apply(page)
  await page.getByRole('searchbox').fill('electrica')
  await expect(page.getByRole('rowheader')).toHaveCount(1)
  await page.getByRole('combobox', { name: 'Ambiente', exact: true }).selectOption('Baño')
  await expect(page.getByText('No hay coincidencias.')).toBeVisible()
  await action(page, 'Limpiar filtros').click()
  await page.getByRole('combobox', { name: 'Rubro', exact: true }).selectOption('doors')
  await expect(action(page, 'Puerta corrediza')).toBeVisible()
  await action(page, 'Puerta corrediza').click()
  page.once('dialog', confirm => confirm.accept())
  await apply(page, 'Eliminar')
  await save(page)
  await page.reload()
  await expect(page.getByRole('rowheader')).toHaveCount(6)
  expect(server.saved().scene).toBeNull()
  expect(server.saved().planning?.items.at(-1)).toMatchObject({ supplier: 'Eléctrica Sur', model: null })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(server.errors).toEqual([])
})

test('AC-02 · include a single wish and return it without duplicating it or losing the quote', async ({ page }) => {
  const server = await open(page, { role: 'editor', planning: plan(example, { ...example, id: 'cabinet-b', name: 'Alacena blanca', unitCents: 35000 }) })
  const amounts = page.locator('.planning-budget dd')
  await expect(amounts.first()).toHaveText('0 €')
  await page.getByRole('button', { name: /^Wishlist 2/ }).click()
  await expect(page.getByText(/Valor de la wishlist/)).toContainText('670 €')
  await action(page, 'Presupuestar · Alacena blanca').click()
  await expect(amounts.first()).toHaveText('350 €')
  await expect(page.getByText(/Valor de la wishlist/)).toContainText('320 €')
  await action(page, 'Deshacer').click()
  await expect(amounts.first()).toHaveText('0 €')
  for (const status of ['planned', 'wish']) {
    await action(page, example.name).click()
    await select(page, 'Estado').selectOption(status)
    await apply(page)
    await expect(amounts.first()).toHaveText(status === 'planned' ? '320 €' : '0 €')
    await save(page)
    const items = server.saved().planning!.items
    expect(items).toHaveLength(2)
    expect(items[0]).toEqual({ ...example, status })
  }
  expect(server.errors).toEqual([])
})

test('AC-03 · forecast partial and final costs, flag unpriced work and keep totals when filtering', async ({ page }) => {
  const server = await open(page, { planning: plan(
    { ...example, id: 'paint', name: 'Pintura', category: 'paint', unitCents: 1250, unit: 'L', quantityMillis: 10000, status: 'planned' },
    { ...example, id: 'fitting', name: 'Instalación', category: 'services', unitCents: 30000, status: 'planned' },
  ) })
  await action(page, 'Definir límite').click()
  await dialog(page).getByLabel('Límite', { exact: true }).fill('500')
  await apply(page)
  await action(page, 'Instalación').click()
  await dialog(page).getByLabel('Gasto real (EUR)').fill('100')
  await expect(select(page, 'Estado').locator('[value=wish]')).toHaveAttribute('disabled')
  await apply(page)
  const amounts = page.locator('.planning-budget dd')
  await expect(amounts).toHaveText(['425 €', '100 €', '425 €', '75 €'])
  await action(page, 'Cómo se calcula la proyección').click()
  await expect(page.getByText(/Al completarlo, usamos el costo final/)).toBeVisible()
  await action(page, 'Instalación').click()
  await select(page, 'Estado').selectOption('done')
  await dialog(page).getByLabel('Costo final (EUR)').fill('400')
  await apply(page)
  await expect(page.getByText('Exceso', { exact: true })).toBeVisible()
  await page.getByRole('searchbox').fill('pintura')
  await expect(page.getByText(/Subtotal de la selección/)).toContainText('125 €')
  await expect(amounts).toHaveText(['425 €', '400 €', '525 €', '25 €'])
  await action(page, 'Agregar').click()
  await dialog(page).getByLabel('Concepto').fill('Flete')
  await select(page, 'Estado').selectOption('planned')
  await apply(page, 'Agregar')
  await expect(page.getByText(/La proyección es parcial/)).toBeVisible()
  await save(page)
  expect(server.saved().planning?.limitCents).toBe(50000)
  expect(server.errors).toEqual([])
})

test('AC-04 · link a model to a wish, compare it and reopen the saved copy and its source', async ({ page }) => {
  const server = await open(page, { planning: plan(example) })
  await action(page, example.name).click()
  await select(page, 'Modelo 3D').selectOption('asset:low-table')
  await apply(page)
  await save(page)
  const original = server.saved().scene!
  const fridge = original.fixtures.find(entry => entry.id === 'k-fridge')!
  await action(page, 'Probar en 3D · ' + example.name).click()
  await expect(action(page, 'Conservar copia')).toBeDisabled()
  await select(page, 'Reemplazar').selectOption('replace:k-fridge')
  await expect(dialog(page).getByRole('img', { name: 'Plano esquemático' })).toBeVisible()
  await expect(dialog(page).locator('[data-selected=true]')).toHaveCount(1)
  await apply(page, 'Original')
  await expect(dialog(page).getByRole('button', { name: 'Original' })).toHaveAttribute('aria-pressed', 'true')
  await apply(page, 'Propuesta')
  await dialog(page).getByLabel('Nombre de la copia').fill('Prueba de cocina')
  await apply(page, 'Conservar copia')
  const layouts = page.getByRole('combobox', { name: 'Distribuciones', exact: true })
  await expect(layouts.locator('option')).toHaveCount(2)
  const copy = await layouts.inputValue()
  await expect(page.getByRole('combobox', { name: /^Objetos colocados/ })).toHaveValue('k-fridge')
  await save(page)
  await page.reload()
  await expect(layouts).toHaveValue(copy)
  const saved = server.saved()
  const [base, proposal] = saved.scene!.editor!.architectures[0].layouts
  expect(base.fixtures).toEqual(original.fixtures)
  expect(proposal.fixtures.find(entry => entry.id === fridge.id)).toMatchObject({
    assetId: 'low-table', position: fridge.position, rotation: fridge.rotation,
  })
  expect(saved.planning?.items[0]).toMatchObject({ status: 'wish', model: { assetId: 'low-table' } })
  await layouts.selectOption(base.id)
  await expect(page.getByRole('combobox', { name: /^Objetos colocados/ }).locator('[value=k-fridge]')).toContainText(fridge.label)
  expect(server.errors).toEqual([])
})

test('AC-04 · an account model can be linked in the item form without duplicating the attachment or editing the layout', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const server = await open(page, { planning: plan(example) })
  const libraryId = 'c2111d2e-33a0-4b79-a3d8-a8bcfe2518ec'
  const assetId = '51fc2880-1588-4af0-9da2-e40485674a26'
  const asset = {
    id: assetId, dimensions: [1, .7, .4], label: 'Alacena a medida',
    url: api + '/assets/' + assetId + '/files/model.glb',
  }
  let grants = 0
  await page.route('**/api/assets', route => route.fulfill({ json: { assets: [{ id: libraryId, label: asset.label }] } }))
  await page.route('**' + api + '/assets', route => {
    expect(route.request().postDataJSON()).toEqual({ assetId: libraryId })
    grants++
    if (grants === 1) return route.fulfill({ status: 503, json: {} })
    return route.fulfill({ status: 201, json: { asset } })
  })
  await action(page, example.name).click()
  await dialog(page).getByLabel('Proveedor').fill('Carpintería Central')
  const expand = action(page, 'Agregar desde mi biblioteca')
  const attach = action(page, 'Agregar al proyecto')
  await expand.click()
  await expect(dialog(page).getByText(/compartís el modelo/)).toBeVisible()
  await expect.poll(() => attach.evaluate(button => {
    const box = button.getBoundingClientRect()
    return button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  })).toBe(true)
  expect(grants).toBe(0)
  await attach.click()
  await expect(dialog(page).getByRole('alert')).toBeVisible()
  await expect(dialog(page).getByLabel('Proveedor')).toHaveValue('Carpintería Central')
  await attach.click()
  const model = select(page, 'Modelo 3D')
  await expect(model).toHaveValue('asset:' + assetId)
  await expand.click()
  await attach.click()
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expect(model.locator('option', { hasText: asset.label })).toHaveCount(1)
  await apply(page)
  await save(page)
  const saved = server.saved()
  expect(saved.planning?.items[0]).toMatchObject({ ...example, model: { levelId: null, assetId }, supplier: 'Carpintería Central' })
  expect(saved.scene?.assets.filter(entry => entry.id === assetId)).toHaveLength(1)
  expect(saved.scene?.fixtures).toEqual(template.fixtures)
  expect(saved.scene?.editor).toEqual(template.editor)
  expect(JSON.stringify(saved)).not.toContain(libraryId)
  expect(server.errors).toEqual([])
})

test('AC-04 · a new object goes to the chosen room and an abandoned comparison makes no edit', async ({ page }) => {
  const server = await open(page, { planning: plan({ ...example, name: 'Mesa de luz', room: 'General', model: { levelId: null, assetId: 'low-table' } }) })
  const trial = action(page, 'Probar en 3D · Mesa de luz')
  await trial.click()
  await expect(dialog(page).getByText(/Activá WebGL para ver el modelo en detalle/)).toBeVisible()
  await dialog(page).locator('g.selectable-fixture').first().dispatchEvent('pointerdown', { isPrimary: true, button: 0 })
  await expect(select(page, 'Reemplazar')).toHaveValue(/^replace:/)
  await page.keyboard.press('Escape')
  await expect(action(page, 'Guardar cambios')).toBeDisabled()
  await trial.click()
  await select(page, 'Reemplazar').selectOption('add')
  await expect(action(page, 'Conservar copia')).toBeDisabled()
  await select(page, 'Ambiente').selectOption('bedroom-2')
  await apply(page, 'Conservar copia')
  await save(page)
  const scene = server.saved().scene!
  expect(scene.fixtures).toHaveLength(template.fixtures.length + 1)
  expect(scene.fixtures.at(-1)).toMatchObject({ assetId: 'low-table', roomId: 'bedroom-2', mobility: 'movable' })
  expect(scene.editor!.architectures[0].layouts[0].fixtures).toEqual(template.fixtures)
  expect(server.errors).toEqual([])
})

test('AC-05 · start at a locked cabinet, cancel and retry, then keep the fitted copy locked', async ({ page }) => {
  const server = await open(page, {}, true)
  const objects = page.getByRole('combobox', { name: /^Objetos colocados/ })
  await objects.selectOption('k-upper')
  await expect(action(page, 'Quitar objeto')).toBeDisabled()
  await action(page, 'Planificar cambio').click()
  await dialog(page).getByLabel('Concepto', { exact: true }).fill('Probar otro frente')
  await select(page, 'Modelo 3D').selectOption('asset:low-table')
  await apply(page, 'Probar en 3D')
  await expect(select(page, 'Reemplazar')).toHaveValue('replace:k-upper')
  await expect(dialog(page)).toContainText('Medida del modelo')
  await expect(dialog(page)).toContainText('Medida instalada')
  await expect(dialog(page)).toContainText('La posición y el bloqueo se mantienen')
  await apply(page, 'Cancelar')
  await action(page, 'Diseño').click()
  const layouts = page.getByRole('combobox', { name: 'Distribuciones', exact: true })
  await expect(layouts.locator('option')).toHaveCount(1)
  await action(page, 'Planificación').click()
  await action(page, 'Probar en 3D · Probar otro frente').click()
  await select(page, 'Reemplazar').selectOption('replace:k-upper')
  await apply(page, 'Conservar copia')
  await objects.selectOption('k-upper')
  await expect(action(page, 'Quitar objeto')).toBeDisabled()
  await expect(page.getByLabel('X (m)', { exact: true })).toBeDisabled()
  await save(page)
  const source = template.fixtures.find(entry => entry.id === 'k-upper')!
  const installed = source.dimensions ?? template.assets.find(asset => asset.id === source.assetId)!.dimensions
  const scene = server.saved().scene!
  expect(scene.fixtures.find(entry => entry.id === source.id)).toMatchObject({
    assetId: 'low-table', mobility: 'fixed', dimensions: installed, position: source.position, rotation: source.rotation,
  })
  expect(scene.editor!.architectures[0].layouts[0].fixtures).toEqual(template.fixtures)
  expect(server.writes).toEqual([1])
  expect(server.errors).toEqual([])
})

test('AC-06 · a focus refresh cannot rebase an open form onto another member’s save', async ({ page }) => {
  const server = await open(page, { role: 'editor', planning: plan(example) })
  await action(page, example.name).click()
  await dialog(page).getByLabel('Proveedor').fill('Proveedor local')
  server.remoteChange({ planning: plan({ ...example, name: 'Precio actualizado' }) })
  const refresh = page.waitForResponse(response => response.url().endsWith(api))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await refresh
  await expect(dialog(page).getByLabel('Proveedor')).toHaveValue('Proveedor local')
  await apply(page)
  await action(page, 'Guardar cambios').click()
  await expect(page.getByRole('alert')).toContainText('Este proyecto cambió en otra sesión')
  expect(server.writes).toEqual([1])
  expect(server.saved().planning!.items[0].name).toBe('Precio actualizado')
  await expect(action(page, example.name)).toBeVisible()
  await action(page, 'Cargar última versión').click()
  await expect(action(page, 'Precio actualizado')).toBeVisible()
  await action(page, 'Precio actualizado').click()
  server.remoteChange({ role: 'viewer' })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(dialog(page)).toHaveCount(0)
  await expect(action(page, 'Agregar')).toHaveCount(0)
  await expect(action(page, 'Guardar cambios')).toHaveCount(0)
  await action(page, 'Precio actualizado').click()
  await expect(dialog(page).getByLabel('Proveedor')).toBeDisabled()
  expect(server.errors).toEqual([])
})

test('AC-03 · large peso totals keep their decimals and currency together on narrow screens', async ({ page }) => {
  const planning: HomePlan = { currency: 'ARS', limitCents: 2_500_000_000, items: [
    { ...example, status: 'planned', unitCents: 1_208_667_269, spentCents: 391_039_141 },
  ] }
  await open(page, { planning })
  const amounts = page.locator('.planning-budget dd')
  await expect(amounts.first()).toHaveText('12.086.672,69 ARS')
  for (const width of [320, 390, 430, 768, 1024]) {
    await page.setViewportSize({ width, height: 840 })
    const lines = await amounts.evaluateAll(rows => rows.map(row => {
      const style = getComputedStyle(row)
      return Math.round(row.clientHeight / parseFloat(style.lineHeight))
    }))
    expect(lines, 'budget totals at ' + width).toEqual([1, 1, 1, 1])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('AC-03 · changing the whole plan currency requires confirmation and leaves amounts intact', async ({ page }) => {
  const server = await open(page, { planning: plan({ ...example, status: 'planned' }) })
  await action(page, 'Definir límite').click()
  await select(page, 'Moneda').selectOption('ARS')
  await dialog(page).getByLabel('Límite', { exact: true }).fill('0')
  page.once('dialog', confirm => confirm.dismiss())
  await apply(page)
  await expect(dialog(page)).toBeVisible()
  page.once('dialog', confirm => confirm.accept())
  await apply(page)
  await expect(page.getByText('Exceso', { exact: true })).toBeVisible()
  await save(page)
  expect(server.saved().planning).toMatchObject({ currency: 'ARS', limitCents: 0, items: [{ unitCents: 32000 }] })
  expect(server.errors).toEqual([])
})
