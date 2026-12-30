import { expect, test, type Page } from '@playwright/test'
import { assetConfiguration, couchieDimensions, couchieModes, laiaDimensions, laiaModes, laiaUrl, libraryKey, twinsDimensions, twinsUrl, type Asset, type LibraryEdit } from '@t3-designer/asset-schema'
import { creditFixture } from './credit-fixture'

test.use({ locale: 'es-AR', viewport: { width: 893, height: 930 } })

const sofa = 'https://couchies.eu/products/couchie?variant=52495204876626'
const create = (id: string, kind: Asset['kind'], dimensions: readonly [number, number, number], url: string): Asset => ({
  id, kind, dimensions: [...dimensions], label: 'Original ' + id, jobId: 'job-' + id, fidelityStatus: 'draft',
  createdAt: '2026-10-04T12:00:00Z', source: { url, description: 'Original ' + id, dimensionalStatus: 'user-supplied' },
  warnings: [], files: { preview: '/demo-assets/dyvlinge-v1/preview.png', model: '/' + id + '.glb', blend: '/' + id + '.blend', manifest: '/' + id + '.json', request: '/request.json' },
})

async function library(page: Page) {
  const assets = [
    ...couchieModes.map(mode => create(mode, 'modular-sofa', couchieDimensions[mode], sofa)).reverse(),
    ...laiaModes.map(mode => create(mode, 'wall-mirror', laiaDimensions[mode], laiaUrl)).reverse(),
    create('small', 'nesting-table', twinsDimensions.small, twinsUrl), create('large', 'nesting-table', twinsDimensions.large, twinsUrl),
  ]
  const state = { writes: [] as LibraryEdit[], fail: false }
  await page.route('**/api/**', route => {
    const req = route.request(), path = new URL(req.url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: { id: 'editor', name: 'Owner', email: 'owner@example.test', role: 'user' } } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [] } })
    if (path === '/api/health') return route.fulfill({ json: { status: 'ok', generationEnabled: false, codex: { available: false, authenticated: false }, blender: { available: true } } })
    if (path === '/api/assets') return route.fulfill({ json: { assets } })
    const asset = assets.find(item => path === '/api/assets/' + item.id)
    if (!asset) return route.fulfill({ status: 404 })
    if (req.method() === 'GET') return route.fulfill({ json: { asset } })
    expect(req.method()).toBe('PATCH')
    const edit = req.postDataJSON() as LibraryEdit
    state.writes.push(edit)
    if (state.fail) return route.fulfill({ status: 503 })
    if ((asset.library?.version ?? 0) !== edit.version) return route.fulfill({ status: 409 })
    const { prefer, version, ...fields } = edit
    for (const other of assets) if (libraryKey(other) === libraryKey(asset)) {
      other.library = { ...other.library, version: version + 1, ...fields, ...(prefer ? { preferredMode: assetConfiguration(asset)?.mode } : {}) }
    }
    return route.fulfill({ json: { asset } })
  })
  return { writes: state.writes, assets, failSave: (value: boolean) => { state.fail = value } }
}

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

test('a keyboard or pointer can edit the title, cancel changes, retry and keep private notes across mirror orientations', async ({ page }) => {
  const { writes, failSave } = await library(page)
  await page.goto('/app/assets')
  await expect(page.locator('.workshop-card')).toHaveCount(4)
  const mirror = page.getByRole('button', { name: 'Revisar Laia · Atmosphera' })
  await expect(mirror).not.toContainText(/orientaciones|versiones/)
  await mirror.click()
  const heading = page.getByRole('heading', { name: 'Laia · Atmosphera' })
  const title = page.getByRole('textbox', { name: 'Nombre del objeto' })
  const pencil = page.getByRole('button', { name: 'Editar nombre' })
  await page.mouse.move(2, 2)
  await expect(pencil).toHaveCSS('opacity', '0')
  await heading.hover()
  await expect(pencil).toHaveCSS('opacity', '1')
  await pencil.click()
  await expect(title).toBeFocused()
  await title.fill(' ')
  await title.press('Enter')
  await expect(title).toHaveAttribute('aria-invalid', 'true')
  await title.press('Escape')
  await expect(pencil).toBeFocused()
  expect(writes).toEqual([])
  await pencil.press('Enter')
  await title.fill('Espejo del vestidor')
  failSave(true)
  await click(page, 'Guardar nombre')
  await expect(page.getByRole('alert')).toContainText('No se pudo guardar')
  await expect(title).toHaveValue('Espejo del vestidor')
  failSave(false)
  await title.press('Enter')
  await expect(page.getByRole('heading', { name: 'Espejo del vestidor' })).toBeVisible()
  await click(page, 'Agregar comentario')
  const comments = page.getByRole('textbox', { name: 'Comentarios' })
  await expect(comments).toBeFocused()
  await comments.fill('Centrar sobre la cómoda')
  await page.getByRole('textbox', { name: 'Descripción', exact: true }).fill('Espejo con marco de cuerda')
  await click(page, 'Guardar')
  await expect(page.getByText('Centrar sobre la cómoda')).toBeVisible()
  const detail = page.getByRole('region', { name: 'Objeto seleccionado' })
  await expect(detail.getByText('58 × 114 × 5 cm', { exact: true })).toBeVisible()
  await click(page, 'Editar detalles')
  await click(page, 'De costado')
  await expect(detail.getByText('114 × 58 × 5 cm')).toBeVisible()
  await expect(detail.getByRole('button', { name: 'Explorar en 3D' })).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Guardar')
  await expect(detail.getByText('114 × 58 × 5 cm')).toBeVisible()
  await expect(detail.getByText('Espejo con marco de cuerda')).toBeVisible()
  await click(page, 'Exportar')
  await expect(detail.getByRole('link', { name: 'Modelo GLB' })).toHaveAttribute('href', '/vertical.glb')
  await page.reload()
  const saved = page.getByRole('button', { name: 'Revisar Espejo del vestidor' })
  await expect(saved).toContainText('114 × 58 × 5 cm')
  await saved.click()
  await expect(detail.getByText('Centrar sobre la cómoda')).toBeVisible()
  expect(writes).toEqual([{ name: 'Espejo del vestidor', version: 0 }, { name: 'Espejo del vestidor', version: 0 },
    { description: 'Espejo con marco de cuerda', comments: 'Centrar sobre la cómoda', version: 1 }, { orientation: [0, 0, -Math.PI / 2], version: 2 }])
})

test('a regular object supports presets, arbitrary angles, reset, cancellation and reload on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const { writes } = await library(page)
  await page.goto('/app/assets?assetId=small')
  const angles = ['X', 'Y', 'Z'].map(axis => page.getByRole('spinbutton', { name: `Giro en el eje ${axis} (grados)` }))
  await click(page, 'Editar detalles')
  await click(page, 'Acostado')
  await expect(angles[0]).toHaveValue('-90')
  await click(page, 'Al revés')
  await expect(angles[2]).toHaveValue('180')
  await click(page, 'Restablecer orientación')
  for (const angle of angles) await expect(angle).toHaveValue('0')
  await click(page, 'De costado')
  await angles[2].press('Escape')
  await expect(page.getByRole('button', { name: 'Imagen', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(writes).toEqual([])
  await click(page, 'Editar detalles')
  await angles[0].fill('361')
  await click(page, 'Guardar')
  expect(writes).toEqual([])
  const degrees = [-32.5, 120, 45]
  for (const [index, angle] of angles.entries()) await angle.fill(String(degrees[index]))
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await click(page, 'Guardar')
  await expect(page.getByRole('button', { name: 'Editar detalles' })).toBeVisible()
  expect(writes).toEqual([{ version: 0, orientation: degrees.map(d => d * Math.PI / 180) }])
  await page.reload()
  await expect(page.getByRole('button', { name: 'Explorar en 3D' })).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Editar detalles')
  for (const [index, angle] of angles.entries()) await expect(angle).toHaveValue(String(degrees[index]))
})

test('a legacy horizontal mirror keeps the original file and does not rotate twice', async ({ page }) => {
  const { assets, writes } = await library(page)
  for (const item of assets.filter(asset => asset.kind === 'wall-mirror')) item.library = { version: 2, preferredMode: 'horizontal' }
  await page.goto('/app/assets?assetId=horizontal')
  const detail = page.getByRole('region', { name: 'Objeto seleccionado' })
  await expect(detail.getByText('114 × 58 × 5 cm')).toBeVisible()
  await click(page, 'Editar detalles')
  await expect(page.getByRole('button', { name: 'De costado' })).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'De pie')
  await click(page, 'Guardar')
  await expect(detail.getByText('58 × 114 × 5 cm')).toBeVisible()
  await click(page, 'Exportar')
  await expect(detail.getByRole('link', { name: 'Modelo GLB' })).toHaveAttribute('href', '/horizontal.glb')
  expect(writes).toEqual([{ version: 2, orientation: [0, 0, 0] }])
})

test('mode search and all exports follow the selected Couchie without breaking exact historical links', async ({ page }) => {
  const { writes } = await library(page)
  await page.goto('/app/assets')
  await click(page, 'Buscar objetos')
  await page.getByRole('searchbox').fill('cama doble')
  const card = page.getByRole('button', { name: 'Revisar Couchie Wine' })
  await expect(card).toContainText('4 modos')
  await expect(page.locator('.workshop-card')).toHaveCount(1)
  await card.click()
  await expect(page.getByRole('button', { name: 'Sofá' })).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Cama doble')
  await expect(page.getByRole('button', { name: 'Cama doble' })).toHaveAttribute('aria-pressed', 'true')
  const detail = page.getByRole('region', { name: 'Objeto seleccionado' })
  await expect(detail.getByText('200 × 18 × 200 cm')).toBeVisible()
  const trigger = detail.getByRole('button', { name: 'Exportar' })
  await trigger.press('ArrowDown')
  const model = detail.getByRole('link', { name: 'Modelo GLB' })
  await expect(model).toBeFocused()
  for (const [label, ext] of [['Modelo GLB', 'glb'], ['Fuente Blender', 'blend'], ['Ficha técnica', 'json']]) {
    await expect(detail.getByRole('link', { name: label })).toHaveAttribute('href', '/double.' + ext)
  }
  await model.press('ArrowUp')
  await expect(detail.getByRole('link', { name: 'Ficha técnica' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(model).toBeHidden()
  await trigger.click()
  await detail.getByRole('heading', { name: 'Detalles', exact: true }).click()
  await expect(model).toBeHidden()
  await click(page, 'Volver a la biblioteca')
  await expect(card).toBeFocused()
  await expect(card).toContainText('200 × 18 × 200 cm')
  await page.goto('/app/assets?assetId=lounge')
  await expect(page.getByRole('button', { name: 'Frente a frente' })).toHaveAttribute('aria-pressed', 'true')
  expect(writes).toEqual([{ version: 0, prefer: true }])
})

test('concurrent changes never silently overwrite an edit and the latest note can be cleared', async ({ page }) => {
  const { assets } = await library(page)
  await page.goto('/app/assets?assetId=small')
  await click(page, 'Editar detalles')
  const notes = page.getByRole('textbox', { name: 'Comentarios' })
  await notes.fill('Borrador')
  assets.find(item => item.id === 'small')!.library = { version: 1, comments: 'Actualizado en otra ventana' }
  await click(page, 'Guardar')
  await expect(page.getByRole('alert')).toContainText('Esta ficha cambió')
  await expect(notes).toHaveValue('Borrador')
  await click(page, 'Cancelar')
  await expect(page.getByText('Actualizado en otra ventana')).toBeVisible()
  await click(page, 'Editar detalles')
  await notes.fill('')
  await expect(notes).toHaveValue('')
  await click(page, 'Guardar')
  await expect(page.getByRole('button', { name: 'Agregar comentario' })).toBeVisible()
  await expect(page.getByText(/La versión 1 y sus archivos|Objeto seleccionado · Versión/i)).toHaveCount(0)
})
