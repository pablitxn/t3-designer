import { expect, test, type Page } from '@playwright/test'
import { creditFixture } from './credit-fixture'
import type { AnswersInput, Asset, CreateJobInput, Job, RevisionInput } from '@t3-designer/asset-schema'

test.use({ locale: 'es-AR' })
test.beforeEach(({ page }) => { page.on('dialog', dialog => dialog.accept()) })
const account = { id: 'test-user', name: 'Usuario de prueba', email: 'owner@example.test', role: 'user' }
const productUrl = 'https://www.ikea.com/es/es/p/dyvlinge-sillon-giratorio-verde-90570836/'
const health = { status: 'ok', codex: { available: true, authenticated: true, authMode: 'chatgpt' }, blender: { available: true }, activeJobId: null }
const photoId = '88d32532-670b-4f6c-8a85-e120b393c67f'
const photo = { name: 'dyvlinge-front.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=', 'base64') }
const image = `data:image/png;base64,${photo.buffer.toString('base64')}`
const reference = { id: photoId, name: photo.name, url: image }
const original: Asset = { id: 'asset-original', jobId: 'job-original', label: 'DYVLINGE verde', kind: 'procedural', dimensions: [.63, .79, .75], createdAt: '2026-10-03T10:00:00Z', source: { url: productUrl, description: 'Sillón giratorio verde.', dimensionalStatus: 'manufacturer-specified' }, fidelityStatus: 'draft', files: { model: '/api/assets/asset-original/files/model.glb', preview: image, blend: '/api/assets/asset-original/files/source.blend', manifest: '/api/assets/asset-original/files/manifest.json', request: '/api/assets/asset-original/files/request.json' }, warnings: [], revision: 1, referenceImages: [reference], visualReview: { verdict: 'revise', summary: 'El respaldo se ve demasiado recto.', issues: ['Falta curvatura en el respaldo.'], iterations: 1 } }
const job = (overrides: Partial<Job> = {}): Job => ({ id: 'job-original', status: 'completed', input: { url: productUrl, notes: '', referenceImageIds: [photoId] }, createdAt: original.createdAt, updatedAt: original.createdAt, stage: 'Objeto guardado.', questions: [], error: null, assetId: original.id, warnings: [], ...overrides })

async function openCreator(page: Page) {
  const uploads: { name: string; dataUrl: string }[] = []
  const submissions: CreateJobInput[] = []
  let jobs: Job[] = []
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (path === '/api/references') { uploads.push(route.request().postDataJSON()); return route.fulfill({ status: 201, json: { reference } }) }
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path.endsWith('/events/stream')) return route.fulfill({ status: 204 })
    if (path === '/api/jobs' && route.request().method() === 'POST') {
      const submitted = route.request().postDataJSON() as CreateJobInput
      submissions.push(submitted)
      jobs = [job({ input: submitted, status: 'queued', assetId: null })]
      return route.fulfill({ status: 202, json: { job: jobs[0] } })
    }
    return route.fulfill({ json: { jobs } })
  })
  await page.goto('/app/assets')
  await expect(page.getByRole('button', { name: 'Crear objeto 3D' })).toBeEnabled()
  return { uploads, submissions }
}

function photoTransfer(page: Page) {
  return page.evaluateHandle(({ data, name, mimeType }) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([Uint8Array.from(atob(data), value => value.charCodeAt(0))], name, { type: mimeType }))
    return transfer
  }, { data: photo.buffer.toString('base64'), name: photo.name, mimeType: photo.mimeType })
}

test('a missing source opens the photo picker and a cancelled confirmation keeps the attached photo', async ({ page }) => {
  const { submissions } = await openCreator(page)
  const submit = page.getByRole('button', { name: 'Crear objeto 3D' })
  const photos = page.getByRole('button', { name: 'Fotos', exact: true })
  await submit.click()
  await expect(photos).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('alert')).toHaveText('Pegá el enlace del producto o adjuntá al menos una foto.')
  await page.locator('#create-photos').setInputFiles(photo)
  const attachment = page.getByRole('button', { name: `Quitar ${photo.name}` })
  await expect(attachment).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  page.removeAllListeners('dialog')
  page.once('dialog', dialog => { void dialog.dismiss() })
  await submit.click()
  await expect(submit).toBeEnabled()
  await expect(attachment).toBeVisible()
  expect(submissions).toHaveLength(0)
  await attachment.click()
  await expect(page.getByLabel('Enlace del producto')).toHaveAttribute('placeholder', 'Enlace o foto')
  await submit.click()
  await expect(page.getByRole('alert')).toHaveText('Pegá el enlace del producto o adjuntá al menos una foto.')
  expect(submissions).toHaveLength(0)
})

for (const method of ['paste', 'drop']) test(`the source field accepts a photo by ${method} without a URL, notes or measurements`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const { uploads, submissions } = await openCreator(page)
  const source = page.getByLabel('Enlace del producto')
  const photos = page.getByRole('button', { name: 'Fotos', exact: true })
  await expect(source).toHaveAttribute('placeholder', 'Enlace o foto')
  await expect(photos).toHaveAttribute('aria-expanded', 'false')
  const dataTransfer = await photoTransfer(page)
  if (method === 'paste') {
    await source.evaluate((field, clipboardData) => field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })), dataTransfer)
  } else {
    await source.dispatchEvent('dragover', { dataTransfer })
    await expect(page.locator('.creator-link')).toHaveAttribute('data-dragging', 'true')
    await source.dispatchEvent('drop', { dataTransfer })
  }
  await dataTransfer.dispose()
  await expect(photos).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
  await expect(source).toHaveValue('')
  await expect(source).toHaveAttribute('placeholder', 'Enlace (opcional)')
  expect(uploads).toEqual([{ name: photo.name, dataUrl: image }])
  await photos.click()
  await page.getByRole('button', { name: 'Crear objeto 3D' }).click()
  await expect(page.getByText('Solicitud recibida. Seguí la generación en el panel de actividad.')).toBeVisible()
  expect(submissions).toEqual([{ notes: '', referenceImageIds: [photoId] }])
  await expect(source).toHaveAttribute('placeholder', 'Enlace o foto')
})

for (const withLink of [true, false]) test(`uploads photos ${withLink ? 'with' : 'without'} a product link and clears only accepted attachments`, async ({ page }) => {
  const { uploads, submissions } = await openCreator(page)
  await page.getByRole('button', { name: 'Fotos', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByText('Elegí fotos o arrastralas acá').click()
  await (await chooser).setFiles({ name: 'unsupported.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') })
  await expect(page.getByRole('alert')).toHaveText('Elegí fotos PNG, JPEG o WebP de hasta 5 MB cada una.')
  expect(uploads).toHaveLength(0)
  await page.locator('#create-photos').setInputFiles([photo, photo, photo, photo, photo])
  await expect(page.getByRole('alert')).toHaveText('Podés adjuntar hasta 4 fotos por solicitud.')
  expect(uploads).toHaveLength(0)
  const dataTransfer = await photoTransfer(page)
  const dropZone = page.locator('.workshop-create .workshop-file-target')
  await dropZone.dispatchEvent('dragover', { dataTransfer })
  await expect(dropZone).toHaveAttribute('data-dragging', 'true')
  await dropZone.dispatchEvent('drop', { dataTransfer })
  await dataTransfer.dispose()
  await expect(page.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
  expect(uploads).toEqual([{ name: photo.name, dataUrl: image }])
  const link = page.getByLabel('Enlace del producto')
  await expect(link).not.toHaveAttribute('required')
  await link.fill('file:///tmp/unsupported')
  await page.getByRole('button', { name: 'Crear objeto 3D' }).click()
  await expect(page.getByRole('alert')).toContainText('Usá un enlace público')
  expect(submissions).toHaveLength(0)
  if (withLink) {
    await link.fill(productUrl)
  } else {
    await link.fill('asd')
    await page.getByRole('button', { name: 'Detalles', exact: true }).click()
    const notes = page.getByLabel('Detalles y preferencias')
    await notes.fill('Mesa baja de madera')
    await page.getByRole('button', { name: 'Medidas', exact: true }).click()
    const dimensions = page.locator('#create-dimensions-panel')
    for (const axis of ['Ancho', 'Alto', 'Fondo']) {
      await dimensions.getByRole('spinbutton', { name: `${axis} (cm)` }).fill('22')
    }
    await expect(dimensions.locator('p')).toHaveCount(0)
    await page.getByRole('button', { name: 'Quitar enlace' }).click()
    await expect(link).toHaveValue('')
    await expect(link).toBeFocused()
    await expect(notes).toHaveValue('Mesa baja de madera')
    await expect(page.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
    await expect(dimensions.locator('p')).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Crear objeto 3D' }).click()
  await expect(page.getByText('Solicitud recibida. Seguí la generación en el panel de actividad.')).toBeVisible()
  expect(submissions).toEqual([{
    ...(withLink ? { url: productUrl, notes: '' } : { notes: 'Mesa baja de madera', dimensions: [.22, .22, .22] }),
    referenceImageIds: [photoId],
  }])
  await expect(page.getByRole('link', { name: /Ver producto original/ })).toHaveCount(withLink ? 1 : 0)
  await expect(page.locator('.workshop-create .workshop-reference-thumbnails')).toHaveCount(0)
})

test('corrects a model using a photo, compares the review and keeps both versions in one library entry', async ({ page }) => {
  let assets: Asset[] = [{ ...original, files: { ...original.files, front: image + '#front', side: image + '#side' } }]
  let jobs = [job()]
  let submitted: RevisionInput | undefined
  const improved: Asset = { ...original, id: 'asset-improved', jobId: 'job-revision', parentAssetId: original.id, revision: 2, createdAt: '2026-10-03T11:00:00Z', files: { ...original.files, model: '/api/assets/asset-improved/files/model.glb' }, visualReview: { verdict: 'revise', summary: 'El respaldo mejoró, pero la textura necesita ajuste.', issues: ['Revisar las costuras laterales.'], iterations: 2 } }
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets } })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path === '/api/references') return route.fulfill({ status: 201, json: { reference } })
    if (path === `/api/references/${photoId}`) return route.fulfill({ json: { reference } })
    if (path === '/api/assets/asset-original/revisions') {
      submitted = route.request().postDataJSON() as RevisionInput
      jobs = [job({ id: 'job-revision', parentAssetId: original.id, assetId: improved.id }), ...jobs]
      assets = [improved, original]
      return route.fulfill({ status: 202, json: { job: jobs[0] } })
    }
    return route.fulfill({ status: 404, json: { error: 'Unknown test route' } })
  })
  await page.goto('/app/assets')
  await page.getByRole('button', { name: 'Revisar DYVLINGE verde', exact: true }).click()
  const detail = page.getByRole('region', { name: 'Objeto seleccionado' })
  await expect(detail.getByRole('region', { name: 'Referencia y resultado' }).getByRole('img', { name: photo.name })).toBeVisible()
  const views = detail.getByRole('group', { name: 'Vistas del modelo' })
  const compare = detail.getByLabel('Vista para comparar')
  await views.getByRole('button', { name: 'Frente' }).click()
  await expect(compare).toHaveValue('front')
  await expect(detail.locator('.workshop-comparison-grid figure:last-child img')).toHaveAttribute('src', image + '#front')
  await compare.selectOption('side')
  await expect(views.getByRole('button', { name: 'Perfil' })).toHaveAttribute('aria-pressed', 'true')
  await expect(detail.locator('.workshop-preview > img')).toHaveAttribute('src', image + '#side')
  await expect(detail.getByText('Falta curvatura en el respaldo.')).toBeVisible()
  await page.getByRole('button', { name: 'Mejorar el parecido', exact: true }).click()
  await detail.getByLabel('¿Qué hay que corregir?').fill('Redondeá el respaldo y bajá el asiento.')
  await page.locator('#revision-photos-asset-original').setInputFiles(photo)
  await expect(detail.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
  await detail.getByRole('button', { name: 'Crear versión mejorada' }).click()
  await expect(page.getByText('Corrección recibida. Podés seguir la nueva versión en el panel de actividad.')).toBeVisible()
  expect(submitted).toEqual({ feedback: 'Redondeá el respaldo y bajá el asiento.', referenceImageIds: [photoId] })
  await expect(page.locator('.workshop-card')).toHaveCount(1)
  await page.getByRole('button', { name: /^Ver objeto/ }).click()
  await expect(detail.getByLabel('Historial de versiones')).toHaveValue(improved.id)
  await expect(detail.getByText('Revisar las costuras laterales.')).toBeVisible()
  await expect(detail.getByText('2 iteraciones registradas', { exact: true })).toBeVisible()
  await detail.getByLabel('Historial de versiones').selectOption(original.id)
  await page.getByRole('button', { name: 'Exportar', exact: true }).click()
  await expect(detail.getByRole('link', { name: 'Modelo GLB' })).toHaveAttribute('href', original.files.model)
  await page.getByRole('button', { name: 'Exportar', exact: true }).click()
  await page.getByRole('button', { name: /^Mejorar el parecido/ }).click()
  await expect(detail.getByLabel('¿Qué hay que corregir?')).toHaveValue('')
  await expect(detail.getByText('Falta curvatura en el respaldo.')).toBeVisible()
  await page.getByRole('button', { name: 'Volver a la biblioteca', exact: true }).click()
  await expect(page.getByText('2 versiones', { exact: true })).toBeVisible()
})

test('failed corrections preserve feedback and photos across object selection', async ({ page }) => {
  const other: Asset = { ...original, id: 'other-object', jobId: 'job-other', label: 'Mesa de prueba' }
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [original, other] } })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [job()] } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path === '/api/references') return route.fulfill({ status: 201, json: { reference } })
    if (path.endsWith('/revisions')) return route.fulfill({ status: 409, json: { error: 'Ya hay una corrección en curso.' } })
    return route.fulfill({ status: 404, json: { error: 'Unknown test route' } })
  })
  await page.goto('/app/assets')
  await page.getByRole('button', { name: 'Revisar DYVLINGE verde', exact: true }).click()
  await page.getByRole('button', { name: /^Mejorar el parecido/ }).click()
  await page.getByLabel('¿Qué hay que corregir?').fill('Conservar el terciopelo verde.')
  await page.locator('#revision-photos-asset-original').setInputFiles(photo)
  await expect(page.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
  await page.getByRole('button', { name: 'Crear versión mejorada' }).click()
  await expect(page.getByRole('alert')).toHaveText('Ya hay una corrección en curso.')
  await page.getByRole('button', { name: 'Volver a la biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Revisar Mesa de prueba', exact: true }).click()
  await page.getByRole('button', { name: /^Mejorar el parecido/ }).click()
  await expect(page.getByLabel('¿Qué hay que corregir?')).toHaveValue('')
  await page.getByRole('button', { name: 'Volver a la biblioteca', exact: true }).click()
  await page.getByRole('button', { name: 'Revisar DYVLINGE verde', exact: true }).click()
  await expect(page.getByLabel('¿Qué hay que corregir?')).toHaveValue('Conservar el terciopelo verde.')
  await expect(page.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
})

test('photo upload completion retains feedback edited while the upload was in flight', async ({ page }) => {
  let finishUpload: (() => void) | undefined
  const pendingUpload = new Promise<void>(resolve => { finishUpload = resolve })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [original] } })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [job()] } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path === '/api/references') { await pendingUpload; return route.fulfill({ status: 201, json: { reference } }) }
    return route.fulfill({ status: 404, json: { error: 'Unknown test route' } })
  })
  await page.goto('/app/assets')
  await page.getByRole('button', { name: 'Revisar DYVLINGE verde', exact: true }).click()
  await page.getByRole('button', { name: /^Mejorar el parecido/ }).click()
  await page.locator('#revision-photos-asset-original').setInputFiles(photo)
  await expect(page.getByText('Subiendo fotos…')).toBeVisible()
  await page.getByLabel('¿Qué hay que corregir?').fill('No perder esta edición mientras sube la foto.')
  finishUpload?.()
  await expect(page.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
  await expect(page.getByLabel('¿Qué hay que corregir?')).toHaveValue('No perder esta edición mientras sube la foto.')
})

test('answers an image clarification with photos alone and keeps minor accepted-review findings visible', async ({ page }) => {
  let activeJob = job({ status: 'needs_input', assetId: null, questions: ['Adjuntá una foto frontal del producto.'] })
  let submitted: AnswersInput | undefined
  const accepted: Asset = { ...original, visualReview: { verdict: 'accept', summary: 'La silueta coincide con la referencia.', issues: ['Los detalles ocultos siguen siendo aproximados.'], iterations: 2 } }
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { user: account } })
    if (path === '/api/credits') return route.fulfill({ json: creditFixture })
    if (path === '/api/health') return route.fulfill({ json: health })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [accepted] } })
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [activeJob] } })
    if (path.endsWith('/events')) return route.fulfill({ json: { events: [] } })
    if (path.endsWith('/events/stream')) return route.fulfill({ status: 204 })
    if (path === '/api/references') return route.fulfill({ status: 201, json: { reference } })
    if (path === '/api/jobs/job-original/answers') {
      submitted = route.request().postDataJSON() as AnswersInput
      activeJob = { ...activeJob, status: 'queued', questions: [] }
      return route.fulfill({ status: 202, json: { job: activeJob } })
    }
    return route.fulfill({ status: 404, json: { error: 'Unknown test route' } })
  })
  await page.goto('/app/assets')
  const continueButton = page.getByRole('button', { name: 'Continuar generación' })
  await expect(continueButton).toBeDisabled()
  await page.locator('#answer-photos-job-original').setInputFiles(photo)
  await expect(continueButton).toBeEnabled()
  await page.getByRole('tab', { name: /^Biblioteca/ }).click()
  await page.getByRole('tab', { name: /^Actividad/ }).click()
  await expect(page.getByRole('button', { name: `Quitar ${photo.name}` })).toBeVisible()
  await expect(page.getByLabel('Tu respuesta')).toHaveValue('')
  await continueButton.click()
  await expect(page.getByText('En cola', { exact: true })).toBeVisible()
  expect(submitted).toEqual({ notes: 'Fotos de referencia adjuntas.', referenceImageIds: [photoId] })
  await page.getByRole('tab', { name: /^Biblioteca/ }).click()
  await page.getByRole('button', { name: 'Revisar DYVLINGE verde', exact: true }).click()
  await expect(page.getByText('Comparación visual aceptada', { exact: true })).toBeVisible()
  await expect(page.getByText('Los detalles ocultos siguen siendo aproximados.')).toBeVisible()
})
