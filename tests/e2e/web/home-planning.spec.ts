import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { couchieDimensions, couchieModes, laiaDimensions, laiaModes, laiaUrl } from '@t3-designer/asset-schema'
import { HomePlanSchema, ProjectSnapshotSchema, type HomePlan, type PlanItem } from '@t3-designer/scene-schema'
import { currentLayout, inspectItem, openLayouts, projectDetails, selectLayout } from './studio-helpers'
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
    id, name, notes: '', ownerId: 'owner', role: 'owner', canViewBudget: true, revision: 1,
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
        const planning = body.planning === undefined ? saved.planning : HomePlanSchema.parse(body.planning)
        saved = { ...saved, revision: saved.revision + 1, notes: body.notes, planning, scene }
      } else if (request.method() === 'GET') {
        const etag = `W/"${saved.revision}-${saved.role}-${saved.canViewBudget}"`
        const headers = { etag, 'cache-control': 'no-store' }
        if (request.headers()['if-none-match'] === etag) return route.fulfill({ status: 304, headers })
        return route.fulfill({ headers, json: { project: saved } })
      }
      return route.fulfill({ json: { project: saved } })
    }
    return route.fulfill({ status: 404, json: { error: 'Unexpected test request' } })
  })
  await page.goto(projectUrl + (inDesign ? '' : '#planning'))
  await expect(page.getByRole('button', { name: 'Planificación', exact: true })).toBeVisible()
  return {
    saved: () => saved, writes, errors,
    changePermission: (canViewBudget: boolean, planning?: HomePlan) => { saved = { ...saved, canViewBudget, planning } },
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
  const amounts = page.locator('.balance strong')
  await expect(amounts.first()).toHaveText('0 €')
  const status = page.getByRole('combobox', { name: 'Filtrar por estado' })
  await status.selectOption('idea')
  await expect(page.locator('.budgetRow')).toHaveCount(2)
  await expect(page.locator('.budgetfoot')).toContainText('670 €')
  await page.getByRole('combobox', { name: 'Estado · 2' }).selectOption('quote')
  await expect(amounts.first()).toHaveText('350 €')
  await expect(page.locator('.budgetfoot')).toContainText('320 €')
  await action(page, 'Deshacer').click()
  await expect(amounts.first()).toHaveText('0 €')
  await status.selectOption('all')
  for (const status of ['planned', 'wish']) {
    await action(page, 'Detalles de ' + example.name).click()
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

test('browser history keeps a budget draft open until its fields have been committed', async ({ page }) => {
  const server = await open(page, { planning: plan(example) })
  const backFromDraft = async () => {
    await page.goBack()
    await expect(page).toHaveURL(projectUrl + '#planning')
    expect(server.writes).toEqual([])
  }
  await action(page, 'Remodelar').click()
  await action(page, 'Planificación').click()
  await action(page, 'Detalles de ' + example.name).click()
  const supplier = dialog(page).getByLabel('Proveedor')
  await supplier.fill('Taller de cocina')
  await backFromDraft()
  await expect(supplier).toHaveValue('Taller de cocina')
  await apply(page)
  const field = page.locator('[data-row="cabinet-a"][data-col="name"]')
  await field.fill('Alacena de cocina')
  await backFromDraft()
  await expect(field).toHaveValue('Alacena de cocina')
  await field.press('Enter')
  await save(page)
  expect(server.writes).toEqual([1])
  expect(server.saved().planning!.items).toEqual([{ ...example, name: 'Alacena de cocina', supplier: 'Taller de cocina' }])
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
  await action(page, 'Detalles de Instalación').click()
  await dialog(page).getByLabel('Gasto real (EUR)').fill('100')
  await expect(select(page, 'Estado').locator('[value=wish]')).toHaveAttribute('disabled')
  await apply(page)
  const amounts = page.locator('.balance strong')
  await expect(amounts).toHaveText(['425 €', '100 €', '325 €', '75 €'])
  await expect(page.locator('.budgetfoot')).toContainText('425 €')
  await action(page, 'Cómo usar la planilla').click()
  await expect(page.getByText(/Al completarlo, usamos el costo final/)).toBeVisible()
  await page.keyboard.press('Escape')
  await action(page, 'Detalles de Instalación').click()
  await select(page, 'Estado').selectOption('done')
  await dialog(page).getByLabel('Costo final (EUR)').fill('400')
  await apply(page)
  await expect(page.getByText('Exceso', { exact: true })).toBeVisible()
  await page.getByRole('searchbox').fill('pintura')
  await expect(page.locator('.budgetfoot')).toContainText('125 €')
  await expect(amounts).toHaveText(['525 €', '400 €', '125 €', '25 €'])
  await page.getByRole('searchbox').clear()
  await expect(page.locator('.budgetfoot')).toContainText('425 €')
  await page.locator('.titleline').getByRole('button', { name: 'Añadir fila' }).click()
  const name = page.getByRole('textbox', { name: 'Concepto · 3' })
  await name.fill('Flete')
  await name.press('Enter')
  await expect(page.getByLabel('La proyección es parcial.')).toBeVisible()
  await expect(page.locator('.budgetfoot')).toContainText('1 sin precio')
  await save(page)
  expect(server.saved().planning?.limitCents).toBe(50000)
  expect(server.errors).toEqual([])
})

test('AC-04 · link a model to a wish, try it and reopen the saved copy and its source', async ({ page }) => {
  const server = await open(page, { planning: plan(example) })
  await action(page, 'Detalles de ' + example.name).click()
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
  await apply(page, 'Quitar prueba')
  await expect(action(page, 'Conservar copia')).toBeDisabled()
  await expect(select(page, 'Reemplazar')).toHaveValue('')
  await select(page, 'Reemplazar').selectOption('replace:k-fridge')
  await dialog(page).getByLabel('Nombre de la copia').fill('Prueba de cocina')
  await apply(page, 'Conservar copia')
  await openLayouts(page)
  await expect(page.locator('.layoutPick')).toHaveCount(2)
  const copy = await currentLayout(page)
  await page.locator('.editing .objectButton').click()
  await expect(page.getByRole('combobox', { name: /^Objetos colocados/ })).toHaveValue('k-fridge')
  await save(page)
  await page.reload()
  expect(await currentLayout(page)).toBe(copy)
  const saved = server.saved()
  const [base, proposal] = saved.scene!.editor!.architectures[0].layouts
  expect(base.fixtures).toEqual(original.fixtures)
  expect(proposal.fixtures.find(entry => entry.id === fridge.id)).toMatchObject({
    assetId: 'low-table', position: fridge.position, rotation: fridge.rotation,
  })
  expect(saved.planning?.items[0]).toMatchObject({ status: 'wish', model: { assetId: 'low-table' } })
  await selectLayout(page, base.id)
  await inspectItem(page, 'k-fridge')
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
  await action(page, 'Detalles de ' + example.name).click()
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

test('the project picker groups modes, starts with library preferences, and only attaches the chosen model', async ({ page }) => {
  const server = await open(page, { planning: plan(example) })
  const sofaUrl = 'https://couchies.eu/products/couchie?variant=52495204876626'
  const assetId = '61fc2880-1588-4af0-9da2-e40485674a26'
  const privateComment = 'Keep this out of shared projects'
  const assets = [
    ...laiaModes.map(mode => ({ id: mode, kind: 'wall-mirror', label: 'Laia ' + mode, dimensions: laiaDimensions[mode],
      source: { url: laiaUrl }, library: { version: 1, preferredMode: 'horizontal' } })),
    ...couchieModes.map(mode => ({ id: mode, kind: 'modular-sofa', label: 'Couchie Wine ' + mode, dimensions: couchieDimensions[mode],
      source: { url: sofaUrl }, library: { version: 2, preferredMode: 'double', name: 'Sofá del estudio', comments: privateComment, orientation: [.2, Math.PI, -.1] } })),
  ]
  const grants: string[] = []
  await page.route('**/api/assets', route => route.fulfill({ json: { assets } }))
  await page.route('**' + api + '/assets', route => {
    grants.push(route.request().postDataJSON().assetId)
    return route.fulfill({ status: 201, json: { asset: { id: assetId, dimensions: couchieDimensions.lounge,
      label: 'Sofá del estudio', url: api + '/assets/' + assetId + '/files/model.glb' } } })
  })
  await action(page, 'Detalles de ' + example.name).click()
  await action(page, 'Agregar desde mi biblioteca').click()
  const picker = select(page, 'Mis assets')
  await expect(picker.locator('option')).toHaveText(['Laia · Atmosphera', 'Sofá del estudio'])
  await expect(select(page, 'Orientación')).toHaveCount(0)
  await expect(picker).toHaveValue('horizontal')
  await picker.selectOption({ label: 'Sofá del estudio' })
  await expect(select(page, 'Modo')).toHaveValue('double')
  await expect(select(page, 'Modo').locator('option')).toHaveText(['Sofá', 'Frente a frente', 'Cama doble', 'Cama individual'])
  await select(page, 'Modo').selectOption('lounge')
  expect(grants).toEqual([])
  await action(page, 'Agregar al proyecto').click()
  await expect(select(page, 'Modelo 3D')).toHaveValue('asset:' + assetId)
  await apply(page)
  await save(page)
  expect(grants).toEqual(['lounge'])
  const saved = server.saved()
  const attached = saved.scene!.assets.find(asset => asset.id === assetId)!
  expect(attached).toMatchObject({ label: 'Sofá del estudio', dimensions: couchieDimensions.lounge, defaultOrientation: [.2, Math.PI, -.1] })
  expect(attached.evidence).toContain(sofaUrl)
  expect(JSON.stringify(saved)).not.toContain(privateComment)
  expect(saved.scene?.fixtures).toEqual(template.fixtures)
  expect(server.errors).toEqual([])
})

test('AC-04 · a new object goes to the chosen room and an abandoned trial makes no edit', async ({ page }) => {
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
  await inspectItem(page, 'k-upper')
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
  await openLayouts(page)
  await expect(page.locator('.layoutPick')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await action(page, 'Planificación').click()
  await action(page, 'Probar en 3D · Probar otro frente').click()
  await select(page, 'Reemplazar').selectOption('replace:k-upper')
  await apply(page, 'Conservar copia')
  await inspectItem(page, 'k-upper')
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

test('revoking budget access without a role or revision change closes a draft and removes financial details', async ({ page }) => {
  const server = await open(page, { role: 'editor', planning: plan(example) })
  await action(page, 'Detalles de ' + example.name).click()
  await dialog(page).getByLabel('Proveedor').fill('Proveedor local')
  server.changePermission(false)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page).toHaveURL(projectUrl + '#editor')
  await expect(dialog(page)).toHaveCount(0)
  await expect(action(page, 'Planificación')).toHaveCount(0)
  await expect(action(page, 'Detalles de ' + example.name)).toHaveCount(0)
  await expect(action(page, 'Guardar cambios')).toBeVisible()
  server.changePermission(true, plan({ ...example, supplier: 'Taller' }))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await action(page, 'Planificación').click()
  await action(page, 'Detalles de ' + example.name).click()
  await expect(dialog(page).getByLabel('Proveedor')).toHaveValue('Taller')
  expect(server.writes).toEqual([])
  expect(server.errors).toEqual([])
})

test('AC-06 · a focus refresh cannot rebase an open form onto another member’s save', async ({ page }) => {
  const server = await open(page, { role: 'editor', planning: plan(example) })
  await action(page, 'Detalles de ' + example.name).click()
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
  await expect(action(page, 'Detalles de ' + example.name)).toBeVisible()
  await action(page, 'Cargar última versión').click()
  await expect(action(page, 'Detalles de Precio actualizado')).toBeVisible()
  await action(page, 'Detalles de Precio actualizado').click()
  server.remoteChange({ role: 'viewer' })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(dialog(page)).toHaveCount(0)
  await expect(action(page, 'Añadir fila')).toHaveCount(0)
  await expect(action(page, 'Guardar cambios')).toHaveCount(0)
  await action(page, 'Detalles de Precio actualizado').click()
  await expect(dialog(page).getByLabel('Proveedor')).toBeDisabled()
  expect(server.errors).toEqual([])
})

test('AC-03 · large peso totals keep their decimals and currency together on narrow screens', async ({ page }) => {
  const planning: HomePlan = { currency: 'ARS', limitCents: 2_500_000_000, items: [
    { ...example, status: 'planned', unitCents: 1_208_667_269, spentCents: 391_039_141 },
  ] }
  await open(page, { planning })
  const amounts = page.locator('.balance strong')
  await expect(amounts.first()).toHaveText('12.086.672,69 ARS')
  for (const width of [320, 390, 430, 768, 1024]) {
    await page.setViewportSize({ width, height: 840 })
    const lines = await amounts.evaluateAll(rows => rows.map(row => {
      const style = getComputedStyle(row)
      return Math.round(row.clientHeight / parseFloat(style.lineHeight))
    }))
    expect(lines, 'budget totals at ' + width).toEqual([1, 1, 1, 1])
    expect(await amounts.evaluateAll(rows => rows.every(el => el.scrollWidth <= el.clientWidth))).toBe(true)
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

test('The save shortcut commits the focused cell once, previews totals and ignores invalid or cancelled values', async ({ page }) => {
  const server = await open(page, { role: 'editor', planning: plan({ ...example, status: 'planned' }) })
  const price = page.getByRole('textbox', { name: 'P. unitario · 1', exact: true })
  const total = page.locator('.balance strong').first()
  await expect(action(page, 'Guardar cambios')).toBeDisabled()
  await price.fill('598,27')
  await expect(total).toContainText('598,27')
  await expect(price).toBeFocused()
  await price.press('Escape')
  await expect(total).toContainText('320')
  await expect(action(page, 'Guardar cambios')).toBeDisabled()
  await price.fill('16,aaa')
  await expect(price).toHaveAttribute('aria-invalid', 'true')
  await price.press('Control+s')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(server.writes).toEqual([])
  await price.fill('456,78')
  await price.press('Meta+s')
  await expect(page.getByText('Cambios guardados.', { exact: true })).toBeVisible()
  await expect(action(page, 'Guardar cambios')).toBeDisabled()
  expect(server.saved().planning!.items[0].unitCents).toBe(45_678)
  await action(page, 'Deshacer').click()
  await expect(total).toContainText('320')
  await price.fill('122,41')
  await price.press('Control+s')
  await expect(action(page, 'Guardar cambios')).toBeDisabled()
  await expect.poll(() => server.saved().planning!.items[0].unitCents).toBe(12_241)
  expect(server.writes).toEqual([1, 2])
  expect(server.errors).toEqual([])
})

test('successive edits to separate rows preserve prior changes through undo, redo and reload', async ({ page }) => {
  const first = { ...example, status: 'planned' as const }
  const server = await open(page, { planning: plan(first, { ...first, id: 'cabinet-b', name: 'Alacena blanca' }) })
  const price = (index: number) => page.getByRole('textbox', { name: 'P. unitario · ' + index, exact: true })
  const total = page.locator('.balance strong').first()
  await price(1).fill('125,45')
  await price(1).press('Enter')
  await expect(price(2)).toBeFocused()
  await price(2).fill('23,75')
  await expect(total).toContainText('149,2')
  await price(2).press('Shift+Enter')
  await expect(price(1)).toBeFocused()
  await action(page, 'Deshacer').click()
  await expect(price(1)).toHaveValue('125,45')
  await expect(price(2)).toHaveValue('320')
  await action(page, 'Rehacer').click()
  await expect(total).toContainText('149,2')
  const saving = page.waitForRequest(request => request.url().endsWith(api) && request.method() === 'PUT')
  const original = server.saved().scene
  await save(page)
  expect(Object.keys((await saving).postDataJSON()).sort()).toEqual(['name', 'notes', 'planning', 'revision'])
  expect(server.saved().scene).toEqual(original)
  expect(server.saved().planning?.items.map(item => item.unitCents)).toEqual([12545, 2375])
  await page.reload()
  await expect(price(1)).toHaveValue('125,45')
  await expect(price(2)).toHaveValue('23,75')
  expect(server.writes).toEqual([1])
  expect(server.errors).toEqual([])
})

test('editing notes sends neither the unchanged budget nor the scene and keeps both after reload', async ({ page }) => {
  const server = await open(page, { planning: plan(example) })
  const before = server.saved()
  await projectDetails(page)
  await page.getByLabel(/^Notas del proyecto/).fill('Revisar el mueble.')
  await page.keyboard.press('Escape')
  const saving = page.waitForRequest(request => request.url().endsWith(api) && request.method() === 'PUT')
  await save(page)
  expect((await saving).postDataJSON()).toEqual({ revision: 1, name: before.name, notes: 'Revisar el mueble.' })
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'P. unitario · 1', exact: true })).toHaveValue('320')
  expect(server.saved().scene).toEqual(before.scene)
  expect(server.saved().planning).toEqual(before.planning)
  expect(server.errors).toEqual([])
})

test('unchanged focus checks skip the body and a revision deferred by a draft is fetched again', async ({ page }) => {
  const server = await open(page, { role: 'editor', planning: plan(example) })
  const price = page.getByRole('textbox', { name: 'P. unitario · 1', exact: true })
  let checks = 0
  page.on('request', request => {
    if (request.method() === 'GET' && request.url().endsWith(api)) checks++
  })
  const refresh = async () => {
    const response = page.waitForResponse(response => response.url().endsWith(api))
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('focus'))
    })
    return (await response).status()
  }
  await price.fill('479,55')
  expect(await refresh()).toBe(304)
  await expect(price).toBeFocused()
  server.remoteChange({ planning: plan({ ...example, unitCents: 44_444 }) })
  expect(await refresh()).toBe(200)
  await expect(price).toHaveValue('479,55')
  await price.press('Escape')
  await expect(price).toHaveValue('320')
  expect(await refresh()).toBe(200)
  await expect(price).toHaveValue('444,44')
  expect(await refresh()).toBe(304)
  expect(checks).toBe(4)
  expect(server.writes).toEqual([])
  expect(server.errors).toEqual([])
})

test('A remote refresh during inline editing preserves the local revision and reports conflicts on save', async ({ page }) => {
  const server = await open(page, { role: 'editor', planning: plan({ ...example, status: 'planned' }) })
  const price = page.getByRole('textbox', { name: 'P. unitario · 1', exact: true })
  await price.fill('479,55')
  server.remoteChange({ planning: plan({ ...example, unitCents: 44_444 }) })
  const refresh = page.waitForResponse(response => response.url().endsWith(api))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await refresh
  await expect(price).toHaveValue('479,55')
  await price.press('Control+s')
  await expect(page.getByRole('alert')).toContainText('Este proyecto cambió en otra sesión')
  expect(server.writes).toEqual([1])
  expect(server.saved().planning!.items[0].unitCents).toBe(44_444)
  await expect(price).toHaveValue('479,55')
  await action(page, 'Cargar última versión').click()
  await expect(price).toHaveValue('444,44')
  expect(server.errors).toEqual([])
})

test('multirow paste, keyboard navigation, undo and filtered Excel export preserve the rows outside the selection', async ({ page }) => {
  const server = await open(page, { planning: plan({ ...example, status: 'planned' }) })
  const field = (column: string, index = 0) => page.locator('input[data-col="' + column + '"]').nth(index)
  const paste = async (value: string) => {
    await field('name').focus()
    await field('name').evaluate((element, payload) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', payload)
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    }, value)
  }
  await paste('Mesa\tCocina\t1\t200\t200\t\tPrevisto\nSillas\tLiving\t4\t58,25\t233\t100\tEn curso')
  await expect(field('name', 1)).toHaveValue('Sillas')
  await expect(page.locator('.balance strong').first()).toContainText('433')
  await field('price').press('Enter')
  await expect(field('price', 1)).toBeFocused()
  await field('price', 1).press('Tab')
  await expect(field('paid', 1)).toBeFocused()
  await paste('No debe guardarse\tSala\t2\t10\nError\tCocina\t-2\t58')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(field('name')).toHaveValue('Mesa')
  await action(page, 'Deshacer').click()
  await expect(field('name')).toHaveValue(example.name)
  await expect(page.locator('tr.budgetRow')).toHaveCount(1)
  await action(page, 'Rehacer').click()
  await page.getByRole('combobox', { name: 'Filtrar por ambiente' }).selectOption('Living')
  await expect(page.locator('tr.budgetRow')).toHaveCount(1)
  const downloaded = page.waitForEvent('download')
  await action(page, 'Descargar filas visibles en CSV para Excel').click()
  const file = await downloaded
  expect(file.suggestedFilename()).toMatch(/-EUR\.csv$/)
  const csv = readFileSync(await file.path(), 'utf8')
  expect(csv).toContain('Sillas')
  expect(csv).toContain('58,25')
  expect(csv).not.toContain('Mesa')
  await save(page)
  expect(server.saved().planning!.items.map(item => [item.name, item.unitCents])).toEqual([['Mesa', 20000], ['Sillas', 5825]])
  expect(server.errors).toEqual([])
})

test('the studio gallery shares one selected revision and budgets its project copy without placing it', async ({ page }) => {
  const server = await open(page, { planning: plan() }, true)
  const projectAsset = '61fc2880-1588-4af0-9da2-e40485674a26'
  const personal = '5f1c855f-5baa-4e49-ad99-f842e735b334'
  const revised = 'c3b30172-3ec2-4c44-82b5-027cba5af775'
  const base = { label: 'Silla', dimensions: [.5, .82, .5], library: { name: 'Silla de nogal', comments: 'Only in my account' } }
  const grants: unknown[] = []
  await page.route('**/api/assets', route => route.fulfill({ json: { assets: [
    { ...base, id: personal, revision: 1, createdAt: '2025-01-01' },
    { ...base, id: revised, parentAssetId: personal, revision: 2, createdAt: '2025-02-01' },
  ] } }))
  await page.route('**' + api + '/assets', route => {
    grants.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { asset: { id: projectAsset, dimensions: base.dimensions,
      label: 'Silla de nogal', url: api + '/assets/' + projectAsset + '/files/model.glb' } } })
  })
  await action(page, 'Más herramientas').click()
  await action(page, 'Mis proyectos').click()
  await expect(action(page, 'Continuar diseño')).toBeVisible()
  await expect(page.locator('.projectCard')).toContainText('Proyecto de prueba')
  await action(page, 'Mis assets').click()
  await expect(page.locator('.librarygrid .piece')).toHaveCount(1)
  await page.getByRole('searchbox').fill('NOGAL')
  await page.locator('.librarygrid .piece').click()
  const history = select(page, 'Historial de versiones')
  await expect(history).toHaveValue(revised)
  await history.selectOption(personal)
  await select(page, 'Colocar en ambiente').selectOption('kitchen')
  expect(grants).toEqual([])
  await apply(page, 'Agregar al proyecto')
  await expect(action(page, 'Añadir a Planificación')).toBeVisible()
  await expect(select(page, 'Colocar en ambiente')).toHaveValue('kitchen')
  expect(grants).toEqual([{ assetId: personal }])
  await apply(page, 'Añadir a Planificación')
  await expect(page).toHaveURL(/#planning$/)
  await save(page)
  const saved = server.saved()
  expect(saved.planning?.items).toHaveLength(1)
  expect(saved.planning?.items[0]).toMatchObject({ name: 'Silla de nogal', status: 'wish', unitCents: null,
    room: template.apartment.rooms.find(room => room.id === 'kitchen')!.name, model: { levelId: null, assetId: projectAsset } })
  expect(saved.scene!.fixtures).toEqual(template.fixtures)
  for (const value of [base.library.comments, personal, revised]) expect(JSON.stringify(saved)).not.toContain(value)
  expect(server.errors).toEqual([])
})
