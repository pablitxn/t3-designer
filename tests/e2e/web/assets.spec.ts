import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { creditFixture } from './credit-fixture'
import { closeSettings, openAccountSection } from './settings-helpers'
import type { Asset, CreateJobInput, Job, JobEvent } from '@t3-designer/asset-schema'

test.use({ locale: 'es-AR' })
test.beforeEach(({ page }) => { page.on('dialog', dialog => dialog.accept()) })
const account = { id: 'test-user', name: 'Usuario de prueba', email: 'owner@example.test', role: 'user' }

const productUrl = 'https://www.ikea.com/es/es/p/strandmon-sillon-20343224/'
const health = { status: 'ok', codex: { available: true, authenticated: true, authMode: 'chatgpt' }, blender: { available: true }, activeJobId: null }
const emptyImage = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect width="100" height="100" fill="%23dddddd"/%3E%3C/svg%3E'
const sampleJob = (overrides: Partial<Job> = {}): Job => ({ id: 'job-live', status: 'analyzing', input: { url: productUrl, notes: '' }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), stage: 'Leyendo las medidas del producto.', questions: [], error: null, assetId: null, warnings: [], ...overrides })
const sampleEvent = (overrides: Partial<JobEvent> = {}): JobEvent => ({ seq: 1, jobId: 'job-live', attempt: 1, at: new Date().toISOString(), kind: 'queued', message: 'Pedido recibido en el taller.', ...overrides })

async function workshop(page: Page) {
  const state = { available: true, jobs: [sampleJob({ status: 'completed', assetId: 'rug' })], requests: [] as string[] }
  const rug: Asset = {
    id: 'rug', jobId: 'job-live', label: 'Alfombra de salón · 120 × 160 cm', kind: 'rug', dimensions: [1.2, .015, 1.6],
    createdAt: state.jobs[0].createdAt, source: { url: productUrl, description: 'Una alfombra de algodón.', dimensionalStatus: 'user-supplied' },
    fidelityStatus: 'draft', warnings: [], files: { model: '#model', preview: emptyImage, blend: '#blend', manifest: '#manifest', request: '#request' },
  }
  const bed: Asset = { ...rug, id: 'bed', jobId: 'job-bed', kind: 'storage-bed', dimensions: [1.86, .47, 2.06], label: 'Cama · 180 × 200 cm' }
  await page.route('**/api/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    state.requests.push(`${request.method()} ${path}`)
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: { ...creditFixture, reserved: 7 } })
    if (path === '/api/billing') return route.fulfill({ json: { mode: 'disabled', currency: 'ARS', products: [], subscription: null, orders: [], payments: [] } })
    if (path === '/api/health') return route.fulfill({ json: { ...health, generationEnabled: state.available, codex: { ...health.codex, authenticated: state.available } } })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [rug, bed] } })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: state.jobs } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path.endsWith('/events/stream')) return route.fulfill({ status: 204 })
    return route.fulfill({ status: 404, json: { error: 'Unexpected test request' } })
  })
  return state
}

async function visitFixture(page: Page, width = .82) {
  const state = await workshop(page)
  const chair: Asset = {
    id: 'one', jobId: 'job-live', kind: 'wingback-chair', dimensions: [width, 1.01, .96],
    createdAt: state.jobs[0].createdAt, label: 'STRANDMON', warnings: [], fidelityStatus: 'draft',
    source: { url: productUrl, description: 'Sillón de prueba', dimensionalStatus: 'manufacturer-specified' },
    files: { model: '/api/assets/one/files/model.glb', preview: emptyImage, blend: '#blend', manifest: '#manifest', request: '#request' },
  }
  await page.route('**/api/assets', route => route.fulfill({ json: { assets: [chair] } }))
  await page.route('**/api/assets/one/files/model.glb', route => route.fulfill({
    contentType: 'model/gltf-binary',
    body: readFileSync(new URL('../../../apps/web/public/demo-assets/strandmon-v1/model.glb', import.meta.url)),
  }))
  await page.route('**/api/projects', route => {
    state.requests.push('GET /api/projects')
    return route.fulfill({ json: { projects: [] } })
  })
  return state
}

test('a visit works without a project and requests AR only on a deliberate tap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const state = await visitFixture(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'xr', { value: {
      isSessionSupported: async (mode: string) => mode === 'immersive-ar',
      requestSession: async (mode: string) => {
        document.documentElement.dataset.requested = mode
        throw new DOMException('Denied', 'NotAllowedError')
      },
    } })
  })
  await page.goto('/app/assets?assetId=one&view=ar')
  const visit = page.getByRole('dialog', { name: 'STRANDMON' })
  const launch = visit.getByRole('button', { name: 'Abrir cámara a escala 1:1' })
  await expect(launch).toBeInViewport({ ratio: .99 })
  await expect(visit).toContainText('82 × 96 × 101 cm')
  expect(await visit.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  expect(state.requests).not.toContain('GET /api/projects')
  expect(await page.locator('html').getAttribute('data-requested')).toBeNull()
  await launch.click()
  await expect(page.locator('html')).toHaveAttribute('data-requested', 'immersive-ar')
  await expect(visit.getByRole('alert')).toContainText('No se autorizó')
  await visit.getByRole('button', { name: 'Mi diseño 3D' }).click()
  await expect(visit).toContainText('Todavía no hay diseños 3D')
  await expect(launch).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(visit).toHaveCount(0)
  await expect(page).not.toHaveURL(/view=ar/)
  expect(state.requests.some(path => !path.startsWith('GET '))).toBe(false)
})

test('Quick Look receives one local USDZ link at fixed scale', async ({ page }) => {
  await visitFixture(page)
  await page.addInitScript(() => {
    const supports = DOMTokenList.prototype.supports
    DOMTokenList.prototype.supports = function (token) { return token === 'ar' || supports.call(this, token) }
  })
  await page.goto('/app/assets?assetId=one')
  await page.getByRole('button', { name: 'Ver en mi espacio' }).click()
  const visit = page.getByRole('dialog', { name: 'STRANDMON' })
  const open = visit.getByRole('link', { name: 'Abrir cámara a escala 1:1' })
  await expect(open).toHaveAttribute('rel', 'ar')
  await expect(open).toHaveAttribute('href', /^blob:.*#allowsContentScaling=0$/)
  const result = await open.evaluate(async node => {
    const url = (node as HTMLAnchorElement).href.split('#')[0]
    const blob = await (await fetch(url)).blob()
    return [node.childNodes.length, node.firstElementChild?.tagName, blob.type, blob.size > 0]
  })
  expect(result).toEqual([1, 'IMG', 'model/vnd.usdz+zip', true])
  await visit.getByRole('button', { name: 'Cerrar visor' }).click()
  await expect(visit).toHaveCount(0)
})

test('a mismatch between the GLB and the listing disables both AR handoffs', async ({ page }) => {
  await visitFixture(page, 82)
  await page.goto('/app/assets?assetId=one')
  await page.getByRole('button', { name: 'Comparar en 3D' }).click()
  const visit = page.getByRole('dialog', { name: 'STRANDMON' })
  await expect(visit.getByRole('alert')).toContainText('No pudimos comprobar la escala')
  await expect(visit.getByText('1:1', { exact: true })).toBeHidden()
  await expect(visit.locator('.visit-actions')).toHaveCount(0)
})

for (const width of [320, 893]) test(`generation status and balances live inside settings without losing a draft at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 568 : 930 })
  const state = await workshop(page)
  state.available = false
  await page.goto('/app/assets')
  const submit = page.getByRole('button', { name: 'Crear objeto 3D' })
  const trigger = page.locator('.settings-trigger')
  const creator = page.getByRole('form', { name: 'Crear un objeto' })
  const url = page.getByLabel('Enlace del producto')
  const messages = ['Créditos disponibles', 'Reservados para trabajos en curso', 'El servicio de IA no está disponible.', 'La generación está deshabilitada para esta cuenta.']
  await expect(page.getByRole('button', { name: /^Revisar Alfombra/ })).toBeInViewport()
  await expect(submit).toBeDisabled()
  await expect(submit).toHaveText('')
  await expect(creator).not.toContainText(/créditos/i)
  await expect(submit).toHaveAccessibleDescription('Consultá la disponibilidad en Configuración. Al generar o reintentar, OpenAI recibe el enlace, las notas, las fotos y los renders para modelar y revisar el objeto. Se pueden consultar los enlaces de producto.')
  await expect(creator.getByRole('button', { name: /Configuración|Costo de generación/ })).toHaveCount(0)
  for (const message of messages) await expect(page.getByText(message)).toHaveCount(0)
  await url.fill(productUrl)
  const unavailable = creator.getByRole('button', { name: 'Generación no disponible', exact: true })
  await unavailable.click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Generación 3D' })).toBeVisible()
  await closeSettings(page)
  await expect(unavailable).toBeFocused()
  await expect(url).toHaveValue(productUrl)
  await url.press('Enter')
  const dialog = await openAccountSection(page, 'Generación 3D')
  for (const message of messages) await expect(dialog.getByText(message)).toBeVisible()
  await expect(dialog.locator('dl dd')).toHaveText(['100', '7', '20 créditos', '10 créditos'])
  await expect(dialog.getByRole('heading', { name: 'Generación 3D' })).toBeVisible()
  expect(await dialog.locator('.settings-content').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  state.available = true
  await dialog.getByRole('button', { name: 'Actualizar estado' }).click()
  await expect(dialog.getByText('Taller conectado')).toBeVisible()
  await closeSettings(page)
  await expect(trigger).toBeFocused()
  await expect(url).toHaveValue(productUrl)
  await expect(submit).toBeEnabled()
  await expect(unavailable).toHaveCount(0)
  expect(state.requests).not.toContain('GET /api/billing')
  await openAccountSection(page, 'Créditos y plan')
  await expect(dialog.getByTestId('credit-balance')).toHaveText('100')
  await closeSettings(page)
  await openAccountSection(page, 'Generación 3D')
  await expect(dialog.getByText('Taller conectado')).toBeVisible()
  await closeSettings(page)
  await expect(page).toHaveURL(/\/app\/assets$/)
  await expect(url).toHaveValue(productUrl)
  expect(state.requests.every(request => request.startsWith('GET '))).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('the library searches full names, restores focus and keeps the selected tab on keyboard navigation', async ({ page }) => {
  const state = await workshop(page)
  await page.goto('/app/assets')
  const search = page.getByRole('searchbox', { name: 'Buscar objetos' })
  const card = page.getByRole('button', { name: 'Revisar Alfombra de salón · 120 × 160 cm' })
  await expect(card).toContainText('120 × 1,5 × 160 cm')
  await expect(card).not.toContainText('120 × 160 cm')
  await expect(page.getByRole('button', { name: /^Revisar Cama/ })).toContainText('180 × 200 cm')
  expect(state.requests.some(path => path.includes('/events'))).toBe(false)
  const toggle = page.getByRole('button', { name: 'Buscar objetos' })
  await expect(search).toBeHidden()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.press('Enter')
  await expect(search).toBeFocused()
  await expect(search).not.toHaveAttribute('placeholder')
  await search.fill('SALON')
  await expect(page.locator('.workshop-card')).toHaveCount(1)
  await card.click()
  await expect(page.getByRole('heading', { name: 'Alfombra de salón · 120 × 160 cm' })).toBeVisible()
  await page.getByRole('button', { name: 'Volver a la biblioteca' }).click()
  await expect(card).toBeFocused()
  await expect(search).toHaveValue('SALON')
  const library = page.getByRole('tab', { name: /^Biblioteca/ })
  const activity = page.getByRole('tab', { name: /^Actividad/ })
  await library.press('ArrowRight')
  await expect(activity).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Historial de creaciones' })).toBeVisible()
  await activity.press('Home')
  await expect(library).toBeFocused()
  await expect(search).toHaveValue('SALON')
  await search.fill('objeto desconocido')
  await expect(page.getByText('No encontramos objetos con ese nombre.')).toBeVisible()
  await page.getByRole('button', { name: 'Ver todos los objetos' }).click()
  await expect(search).toBeFocused()
  await expect(page.locator('.workshop-card')).toHaveCount(2)
  await search.fill('cama')
  await search.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(search).toBeHidden()
  await expect(page.locator('.workshop-card')).toHaveCount(2)
  await toggle.click()
  await expect(search).toHaveValue('')
  await search.fill('cama')
  await toggle.click()
  await expect(search).toBeHidden()
  await expect(page.locator('.workshop-card')).toHaveCount(2)
})

test('invalid input reopens collapsed measurements before any generation request', async ({ page }) => {
  const state = await workshop(page)
  await page.goto('/app/assets')
  const submit = page.getByRole('button', { name: 'Crear objeto 3D' })
  await submit.click()
  await expect(page.getByLabel('Enlace del producto')).toBeFocused()
  await expect(page.getByRole('alert')).toHaveText('Pegá el enlace del producto o adjuntá al menos una foto.')
  await page.getByLabel('Enlace del producto').fill(productUrl)
  const measurements = page.getByRole('button', { name: 'Medidas', exact: true })
  await measurements.click()
  await page.locator('#create-width').fill('120')
  await measurements.click()
  await submit.click()
  await expect(measurements).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#create-height')).toBeFocused()
  await expect(page.locator('#create-height')).toHaveAccessibleDescription('Completá las tres medidas o dejalas vacías.')
  await page.locator('#create-height').fill('75')
  await page.locator('#create-depth').fill('3000')
  await measurements.click()
  await submit.click()
  await expect(page.locator('#create-depth')).toBeFocused()
  await expect(page.locator('#create-depth')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('#create-width')).toHaveValue('120')
  expect(state.requests.every(request => request.startsWith('GET '))).toBe(true)
})

test('finishing a running job leaves the result in activity until the user opens it', async ({ page }) => {
  await page.clock.install()
  const state = await workshop(page)
  state.jobs = [sampleJob({ status: 'generating' })]
  await page.goto('/app/assets')
  await expect(page.getByRole('heading', { name: 'Generación en vivo' })).toBeVisible()
  state.jobs = [sampleJob({ status: 'completed', assetId: 'rug' }), sampleJob({ id: 'job-next', status: 'queued' })]
  await page.clock.fastForward(3100)
  await expect(page.getByRole('tab', { name: /^Actividad/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('Creación seleccionada')).toHaveValue('job-live')
  await page.getByRole('button', { name: 'Ver objeto', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Alfombra de salón/ })).toBeVisible()
})

test('the public asset gallery shows real saved examples with only the session check and preserves navigation', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/api/**', route => { requests.push(`${route.request().method()} ${route.request().url()}`); return route.fulfill({ status: 401, json: { error: 'Unauthorized' } }) })
  await page.goto('/#assets')
  await expect(page.getByRole('heading', { name: 'Muebles y decoración', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Objetos disponibles', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Historial guardado' })).toHaveCount(0)
  await expect(page.locator('.public-asset-gallery')).not.toContainText('Selección de la demo')
  await expect(page.getByRole('link', { name: '+ Crear un objeto' })).toHaveAttribute('href', '/app/assets')
  await expect(page.getByRole('link', { name: 'Iniciar sesión para crear' })).toHaveAttribute('href', '/app/assets')
  await expect(page.getByRole('button', { name: 'Revisar STRANDMON' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar DYVLINGE' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar FÅGELFJÄLLET' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Crear objeto 3D' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Revisar DYVLINGE' }).click()
  const detail = page.getByRole('region', { name: 'Objeto seleccionado' })
  await expect(detail.getByText('Necesita otra corrección', { exact: true })).toBeVisible()
  await expect(detail.getByRole('img')).toHaveAttribute('src', '/demo-assets/dyvlinge-v3/preview.png')
  await page.getByLabel('Historial de versiones').selectOption('dyvlinge-v2')
  await expect(detail.getByText('Necesita otra corrección', { exact: true })).toBeVisible()
  await expect(detail.getByRole('img')).toHaveAttribute('src', '/demo-assets/dyvlinge-v2/preview.png')
  await page.getByLabel('Historial de versiones').selectOption('dyvlinge-v1')
  await expect(detail.getByRole('img')).toHaveAttribute('src', '/demo-assets/dyvlinge-v1/preview.png')
  await expect(detail.getByText('Necesita otra corrección', { exact: true })).toHaveCount(0)
  await detail.getByRole('button', { name: 'Frente', exact: true }).click()
  await expect(detail.getByRole('img')).toHaveAttribute('src', '/demo-assets/dyvlinge-v1/front.png')
  await expect(detail.getByRole('img')).toHaveJSProperty('naturalWidth', 512)
  await detail.getByRole('button', { name: 'Explorar en 3D', exact: true }).click()
  await expect(detail.getByText(/La vista 3D necesita WebGL 2/)).toBeVisible()
  await page.getByRole('button', { name: 'Revisar FÅGELFJÄLLET' }).click()
  await expect(detail.getByText('152 × 101 × 207 cm', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Historial de versiones').locator('option')).toHaveCount(2)
  expect(requests).toEqual([`GET ${new URL('/api/me', page.url())}`])
  await page.getByRole('button', { name: 'Ficha del inmueble', exact: true }).click()
  await expect(page.locator('.dossier-hero')).toBeVisible()
})

test('creates a dimensioned asset, answers missing information and reviews its local files', async ({ page }) => {
  let jobs: Job[] = []
  let assets: Asset[] = []
  let submitted: CreateJobInput | undefined
  let answered: unknown
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path.endsWith('/events/stream')) return route.fulfill({ status: 204 })
    if (path === '/api/jobs' && route.request().method() === 'POST') {
      submitted = route.request().postDataJSON() as CreateJobInput
      const job: Job = { id: 'job-one', status: 'needs_input', input: submitted, createdAt: '2026-10-03T10:00:00Z', updatedAt: '2026-10-03T10:00:00Z', stage: 'Confirmá la variante del producto.', questions: ['¿Qué color querés usar?'], error: null, assetId: null, warnings: [] }
      jobs = [job]
      return route.fulfill({ status: 202, json: { job } })
    }
    if (path === '/api/jobs/job-one/answers') {
      answered = route.request().postDataJSON()
      jobs = [{ ...jobs[0], status: 'completed', assetId: 'asset-one', questions: [], stage: 'Objeto guardado.' }]
      assets = [{ id: 'asset-one', jobId: 'job-one', label: 'STRANDMON gris oscuro', kind: 'wingback-chair', dimensions: [.82, 1.01, .96], createdAt: '2026-10-03T10:01:00Z', source: { url: productUrl, description: 'Sillón orejero de tela gris.', dimensionalStatus: 'user-supplied' }, fidelityStatus: 'draft', files: { model: '/api/assets/asset-one/files/model.glb', preview: emptyImage, blend: '/api/assets/asset-one/files/source.blend', manifest: '/api/assets/asset-one/files/manifest.json', request: '/api/assets/asset-one/files/request.json' }, warnings: ['Revisar las costuras.'] }]
      return route.fulfill({ json: { job: jobs[0] } })
    }
    return route.fulfill({ json: { jobs } })
  })
  await page.goto('/app/assets')
  await expect(page.getByRole('button', { name: 'Crear objeto 3D' })).toBeEnabled()
  await page.getByLabel('Enlace del producto').fill(productUrl)
  await page.getByRole('button', { name: 'Detalles', exact: true }).click()
  await page.getByLabel('Detalles y preferencias').fill('Tela gris y patas negras')
  await page.getByRole('button', { name: 'Medidas', exact: true }).click()
  await page.locator('#create-width').fill('82')
  await page.locator('#create-height').fill('101')
  await page.locator('#create-depth').fill('96')
  await page.getByRole('button', { name: 'Crear objeto 3D' }).click()
  await expect(page.getByText('¿Qué color querés usar?', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Enlace del producto')).toHaveValue('')
  for (const name of ['Detalles', 'Medidas', 'Fotos']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-expanded', 'false')
  }
  await expect(page.getByLabel('Detalles y preferencias')).toHaveValue('')
  await expect(page.locator('#create-width')).toHaveValue('')
  await expect(page.locator('#create-height')).toHaveValue('')
  await expect(page.locator('#create-depth')).toHaveValue('')
  expect(submitted).toEqual({ url: productUrl, notes: 'Tela gris y patas negras', dimensions: [.82, 1.01, .96] })
  await page.getByLabel('Tu respuesta').fill('Gris oscuro Nordvalla')
  await page.getByRole('button', { name: 'Continuar generación' }).click()
  await page.getByRole('button', { name: /^Ver objeto/ }).click()
  await expect(page.getByRole('heading', { name: 'STRANDMON gris oscuro' })).toBeVisible()
  expect(answered).toEqual({ notes: 'Gris oscuro Nordvalla' })
  await page.getByRole('button', { name: 'Exportar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Modelo GLB' })).toHaveAttribute('href', '/api/assets/asset-one/files/model.glb')
  await expect(page.getByRole('link', { name: 'Fuente Blender' })).toHaveAttribute('href', '/api/assets/asset-one/files/source.blend')
  await expect(page.getByRole('region', { name: 'Objeto seleccionado' }).getByText('82 × 101 × 96 cm')).toBeVisible()
  await page.getByRole('button', { name: 'Explorar en 3D' }).click()
  await expect(page.getByText(/La vista 3D necesita WebGL 2/)).toBeVisible()
})

test('job cancellation and retry update the persisted activity view', async ({ page }) => {
  let job: Job = { id: 'job-cancel', status: 'analyzing', input: { url: productUrl, notes: '' }, createdAt: '2026-10-03T10:00:00Z', updatedAt: '2026-10-03T10:00:00Z', stage: 'Analizando las medidas.', questions: [], error: null, assetId: null, warnings: [] }
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path.endsWith('/events/stream')) return route.fulfill({ status: 204 })
    if (path.endsWith('/cancel')) { job = { ...job, status: 'cancelled' }; return route.fulfill({ json: { job } }) }
    if (path.endsWith('/retry')) { job = { ...job, status: 'queued' }; return route.fulfill({ json: { job } }) }
    return route.fulfill({ json: { jobs: [job] } })
  })
  await page.goto('/app/assets')
  await expect(page.getByText('Analizando las medidas.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(page.getByText('Cancelado', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click()
  await expect(page.getByText('En cola', { exact: true })).toBeVisible()
})

test('a rejected request preserves the draft and lets the user correct it', async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (route.request().method() === 'POST') return route.fulfill({ status: 400, json: { error: 'No se pudo aceptar este producto.' } })
    return route.fulfill({ json: { jobs: [] } })
  })
  await page.goto('/app/assets')
  await expect(page.getByRole('button', { name: 'Crear objeto 3D' })).toBeEnabled()
  await page.getByLabel('Enlace del producto').fill(productUrl)
  await page.getByRole('button', { name: 'Detalles', exact: true }).click()
  await page.getByLabel('Detalles y preferencias').fill('Mantener la tela gris')
  await page.getByRole('button', { name: 'Medidas', exact: true }).click()
  await page.locator('#create-width').fill('82')
  await page.locator('#create-height').fill('101')
  await page.locator('#create-depth').fill('96')
  await page.getByRole('button', { name: 'Crear objeto 3D' }).click()
  await expect(page.getByRole('alert')).toHaveText('No se pudo aceptar este producto.')
  await expect(page.getByLabel('Enlace del producto')).toHaveValue(productUrl)
  await expect(page.getByLabel('Detalles y preferencias')).toHaveValue('Mantener la tela gris')
  await expect(page.locator('#create-height')).toHaveValue('101')
  await expect(page.getByRole('button', { name: 'Crear objeto 3D' })).toBeEnabled()
})

test('late create responses preserve edits for the next object and block duplicate submits', async ({ page }) => {
  let posts = 0
  let jobs: Job[] = []
  let finishRequest: (() => void) | undefined
  const pendingRequest = new Promise<void>(resolve => { finishRequest = resolve })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path.endsWith('/events/stream')) return route.fulfill({ status: 204 })
    if (route.request().method() === 'POST') {
      posts += 1
      await pendingRequest
      jobs = [sampleJob()]
      return route.fulfill({ status: 202, json: { job: jobs[0] } })
    }
    return route.fulfill({ json: { jobs } })
  })
  await page.goto('/app/assets')
  await expect(page.getByRole('button', { name: 'Crear objeto 3D' })).toBeEnabled()
  await page.getByLabel('Enlace del producto').fill(productUrl)
  await page.getByRole('button', { name: 'Crear objeto 3D' }).click()
  await expect.poll(() => posts).toBe(1)
  await page.locator('.workshop-create').dispatchEvent('submit')
  await page.getByLabel('Enlace del producto').fill('https://www.ikea.com/es/es/p/next-product/')
  await page.getByRole('button', { name: 'Detalles', exact: true }).click()
  await page.getByLabel('Detalles y preferencias').fill('Este es mi próximo objeto')
  finishRequest?.()
  await expect(page.getByText('Solicitud recibida. Seguí la generación en el panel de actividad.')).toBeVisible()
  await expect(page.getByLabel('Enlace del producto')).toHaveValue('https://www.ikea.com/es/es/p/next-product/')
  await expect(page.getByLabel('Detalles y preferencias')).toHaveValue('Este es mi próximo objeto')
  expect(posts).toBe(1)
  await page.getByRole('button', { name: 'Nuevo objeto', exact: true }).click()
  await expect(page.getByLabel('Enlace del producto')).toBeFocused()
})

test('streams timestamped activity and source links, deduplicates replay and selects historical jobs', async ({ page }) => {
  const historyJob = sampleJob({ id: 'job-old', status: 'completed', createdAt: '2026-10-02T10:00:00Z', updatedAt: '2026-10-02T10:01:00Z' })
  const initial = sampleEvent()
  const search = sampleEvent({ seq: 2, kind: 'search', message: 'Buscando fotos del sillón.', detail: 'Consulta: STRANDMON gris oscuro dimensiones' })
  const source = sampleEvent({ seq: 3, kind: 'source', message: 'Ficha del fabricante consultada.', url: productUrl })
  const streamed = [initial, search, source, source]
  let requestedAfter = ''
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/me') return route.fulfill({ json: { user: account } })
    if (url.pathname === '/api/credits') return route.fulfill({ json: creditFixture })
    if (url.pathname === '/api/health') return route.fulfill({ json: health })
    if (url.pathname === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (url.pathname === '/api/jobs') return route.fulfill({ json: { jobs: [sampleJob(), historyJob] } })
    if (url.pathname === '/api/jobs/job-old/events') return route.fulfill({ json: { events: [] } })
    if (url.pathname.endsWith('/events/stream')) {
      requestedAfter = url.searchParams.get('after') ?? ''
      return route.fulfill({ contentType: 'text/event-stream', body: streamed.map(event => `id: ${event.seq}\nevent: activity\ndata: ${JSON.stringify(event)}\n\n`).join('') })
    }
    return route.fulfill({ json: { events: url.searchParams.get('after') === '0' ? [initial] : streamed.filter(event => event.seq > Number(url.searchParams.get('after'))) } })
  })
  await page.goto('/app/assets')
  const activity = page.getByRole('region', { name: 'Actividad del taller' })
  await expect(activity.getByText('Ficha del fabricante consultada.', { exact: true })).toHaveCount(1)
  expect(requestedAfter).toBe('1')
  await expect(activity.getByRole('link', { name: 'www.ikea.com ↗', exact: true })).toHaveAttribute('href', productUrl)
  await activity.getByText('Ver detalles', { exact: true }).click()
  await expect(activity.getByText('Consulta: STRANDMON gris oscuro dimensiones')).toBeVisible()
  await expect(activity.locator('.workshop-event time')).toHaveCount(3)
  await page.getByLabel('Creación seleccionada').selectOption('job-old')
  await expect(activity.getByText('Esta creación es anterior al registro de actividad. Su historial detallado no está disponible.')).toBeVisible()
  await expect(activity.getByText('Ficha del fabricante consultada.')).toHaveCount(0)
})

test('fallback polling recovers an unavailable activity feed without losing recorded events', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'EventSource', { value: undefined }))
  let available = false
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [sampleJob()] } })
    if (!available) return route.fulfill({ status: 503, json: { error: 'Unavailable' } })
    return route.fulfill({ json: { events: [sampleEvent({ kind: 'render', message: 'Render recuperado después de reconectar.' })] } })
  })
  await page.goto('/app/assets')
  await expect(page.getByText('Sin conexión con la actividad. Reintentando…')).toBeVisible()
  available = true
  await expect(page.getByText('Render recuperado después de reconectar.')).toBeVisible()
  await expect(page.getByText('Actualizando periódicamente', { exact: true })).toBeVisible()
})

test('switching history discards delayed events from the previous creation on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let releaseEvents: (() => void) | undefined
  const pendingEvents = new Promise<void>(resolve => { releaseEvents = resolve })
  const oldJob = sampleJob({ id: 'job-old', status: 'completed' })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [sampleJob(), oldJob] } })
    if (path === '/api/jobs/job-live/events') {
      await pendingEvents
      return route.fulfill({ json: { events: [sampleEvent({ message: 'Respuesta tardía del trabajo anterior.' })] } })
    }
    return route.fulfill({ json: { events: [sampleEvent({ jobId: 'job-old', kind: 'complete', message: 'Este es el historial que elegiste.' })] } })
  })
  await page.goto('/app/assets')
  await expect(page.getByText('Cargando la actividad…')).toBeVisible()
  await page.getByLabel('Creación seleccionada').selectOption('job-old')
  await expect(page.getByText('Este es el historial que elegiste.')).toBeVisible()
  releaseEvents?.()
  await expect(page.getByText('Respuesta tardía del trabajo anterior.')).toHaveCount(0)
  await expect(page.locator('.workshop-activity')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('initial workshop connection completes without waiting for the polling interval after StrictMode replay', async ({ page }) => {
  // Delay only workshop polling; React's lazy loading and scheduler stay real.
  await page.addInitScript(() => {
    const browserWindow: Window = window
    const interval = browserWindow.setInterval.bind(browserWindow)
    browserWindow.setInterval = (handler, delay, ...args) => interval(handler, delay === 3000 ? 60_000 : delay, ...args)
  })
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [] } })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    return route.fulfill({ status: 404, json: { error: 'Unknown fixture route' } })
  })
  await page.goto('/app/assets')
  await expect(page.getByRole('button', { name: 'Crear objeto 3D' })).toBeEnabled()
  await openAccountSection(page, 'Generación 3D')
  await expect(page.getByRole('dialog').getByText('Taller conectado', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('expired access and provider spending limits preserve the draft and library until recovery', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state = await workshop(page)
  let issue: 'expired' | 'billing' | undefined = 'expired'
  await page.route('**/api/health', route => route.fulfill({ json: {
    ...health, generationEnabled: true,
    codex: { ...health.codex, available: !issue, authenticated: issue !== 'expired', issue, authMode: 'api-key', model: 'gpt-6.3-astra', reasoning: 'persistent' },
  } }))
  await page.goto('/app/assets')
  const creator = page.getByRole('form', { name: 'Crear un objeto' })
  const submit = creator.getByRole('button', { name: 'Crear objeto 3D' })
  const input = page.getByLabel('Enlace del producto')
  await input.fill(productUrl)
  await expect(submit).toBeDisabled()
  await expect(submit).toHaveAccessibleDescription(/clave de OpenAI del taller venció/)
  await expect(page.getByRole('button', { name: /^Revisar Alfombra/ })).toBeVisible()
  await creator.getByRole('button', { name: 'Generación no disponible' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('gpt-6.3-astra · Persistent')).toBeVisible()
  await expect(dialog.getByText(/clave de OpenAI del taller venció/)).toBeVisible()
  issue = 'billing'
  await dialog.getByRole('button', { name: 'Actualizar estado' }).click()
  await expect(dialog.getByText(/Tus créditos de T3 son independientes/)).toBeVisible()
  await closeSettings(page)
  await expect(submit).toHaveAccessibleDescription(/Tus créditos de T3 son independientes/)
  await expect(submit).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  issue = undefined
  await expect(submit).toBeEnabled({ timeout: 10_000 })
  await expect(input).toHaveValue(productUrl)
  expect(state.requests).not.toContain('POST /api/jobs')
})
