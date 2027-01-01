import { action, openLayouts, projectDetails } from './studio-helpers'
import type { Object3D, Mesh } from 'three'
import { expect, test, type Page } from '@playwright/test'

async function seedLibraryModel(page: Page, origin: string) {
  // Seed a synthetic asset through the real queue; its GLB is copied from the existing public catalog.
  const response = await page.request.post('/api/jobs', { headers: { Origin: origin, 'Idempotency-Key': crypto.randomUUID() },
    data: { url: 'https://example.test/existing-glb', notes: 'WebGL QA fixture', dimensions: [1.2, .75, .7] } })
  expect(response.status()).toBe(202)
  const { job } = await response.json()
  let assetId = ''
  await expect.poll(async () => {
    const current = (await (await page.request.get(`/api/jobs/${job.id}`)).json()).job
    assetId = current.assetId ?? ''; return current.status
  }, { timeout: 20_000 }).toBe('completed')
  return assetId
}

// Browser rendering of existing assets only; no model, provider or Blender runs.
test('OWNER-WEBGL existing GLB and accepted fixture geometry render in the private editor', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.context().route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort())
  await page.goto('/login')
  await page.getByLabel('Correo electrónico', { exact: true }).fill('owner-standard@example.test')
  await page.getByLabel(/^Contraseña/).fill('Synthetic-QA-password-2026')
  await page.getByRole('button', { name: /^Iniciar sesión/ }).click()
  await expect(page).toHaveURL(/\/app$/)
  await page.getByRole('button', { name: /Nuevo proyecto/ }).first().click()
  await page.getByLabel('Nombre del proyecto', { exact: true }).fill(`GLB existente ${test.info().project.name}`)
  await page.getByRole('button', { name: 'Crear proyecto', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Las bases de tu proyecto', exact: true })).toBeVisible()
  const id = page.url().split('/').at(-1)!
  page.on('dialog', dialog => { void dialog.accept() })
  for (const target of ['dwelling', 'building']) {
    const area = page.getByTestId(`foundation-agent-${target}`)
    await area.getByRole('button', { name: /^Iniciar modelado/ }).click()
    await expect(area.getByRole('button', { name: 'Usar esta versión', exact: true })).toBeEnabled({ timeout: 30_000 })
    const canvas = area.locator('canvas').first()
    await expect(canvas).toBeVisible({ timeout: 30_000 })
    expect(await canvas.evaluate(element => !!(element as HTMLCanvasElement).getContext('webgl2'))).toBe(true)
    await canvas.scrollIntoViewIfNeeded()
    await canvas.screenshot({ path: test.info().outputPath(`${target}-webgl.png`) })
    await area.getByRole('button', { name: 'Usar esta versión', exact: true }).click()
    await expect(page.getByText('Cambios guardados.', { exact: true })).toBeVisible()
  }
  const assetId = await seedLibraryModel(page, new URL(page.url()).origin)
  await page.reload()
  await projectDetails(page)
  await page.getByRole('combobox', { name: 'Mis assets', exact: true }).selectOption(assetId)
  await page.getByRole('button', { name: 'Agregar al proyecto', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Agregar al proyecto', exact: true })).toBeEnabled()
  await page.keyboard.press('Escape')
  await action(page, 'Muebles').click()
  await action(page, 'Agregar de mi biblioteca').click()
  await action(page, 'En el proyecto').click()
  await page.locator('.studio-catalog .piece').first().click()
  await page.getByRole('button', { name: /^Agregar a / }).click()
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click()
  await expect(page.getByText('Cambios guardados.', { exact: true })).toBeVisible()
  const project = (await (await page.request.get(`/api/projects/${id}`)).json()).project
  const fixtureId = project.scene.fixtures[0].id
  const modelURL = project.scene.assets[0].url
  expect((await page.request.get(modelURL)).status()).toBe(200)
  const editor = page.getByRole('region', { name: 'Diseñá tu departamento', exact: true })
  const canvas = editor.locator('canvas').first()
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  await canvas.scrollIntoViewIfNeeded()
  const store = await page.evaluateHandle(async () => {
    const module = performance.getEntriesByType('resource').find(entry => entry.name.includes('/@react-three_fiber.js'))
    if (!module) throw new Error('React Three Fiber module missing')
    const fiber = await import(/* @vite-ignore */ module.name)
    const element = [...document.querySelectorAll('section')].find(section => section.getAttribute('aria-label') === 'Diseñá tu departamento')!.querySelector('canvas')
    return fiber._roots.get(element).store
  })
  const rendering = async () => store.evaluate((store, id) => {
    const { gl, scene } = store.getState()
    let modelVertices = 0
    scene.getObjectByName(id)?.traverse((child: Object3D) => {
      const mesh = child as Mesh
      if (mesh.isMesh) modelVertices += mesh.geometry.attributes.position?.count ?? 0
    })
    return { calls: gl.info.render.calls, triangles: gl.info.render.triangles, modelVertices, contextLost: gl.getContext().isContextLost() }
  }, fixtureId)
  await expect.poll(async () => (await rendering()).modelVertices, { timeout: 30_000 }).toBeGreaterThan(100)
  const observed = await rendering()
  expect(observed.calls).toBeGreaterThan(0); expect(observed.triangles).toBeGreaterThan(0); expect(observed.contextLost).toBe(false)
  expect(errors).toEqual([])
  await test.info().attach('software-webgl-observation', { body: JSON.stringify({ viewport: test.info().project.use.viewport, rendering: observed, modelURL, quality3DValidated: false }), contentType: 'application/json' })
  await canvas.screenshot({ path: test.info().outputPath('existing-glb-webgl.png') })
})

for (const source of ['catalog', 'library']) test(`OWNER-WEBGL planning previews a ${source} model at a stable camera and saves only the copy`, async ({ page, baseURL }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.context().route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort())
  const headers = { Origin: baseURL! }
  const login = await page.request.post('/api/account/sign-in', {
    headers, data: { email: 'owner-standard@example.test', password: 'Synthetic-QA-password-2026' },
  })
  expect(login.ok()).toBe(true)
  const created = await page.request.post('/api/projects', { headers, data: { name: 'Cocina', template: 't3' } })
  expect(created.status()).toBe(201)
  const { project } = await created.json()
  let assetId = 'base-cabinet'
  let width = .6
  const name = source === 'catalog' ? 'Cajonera' : 'Modelo de mi biblioteca'
  await page.goto(`/app/projects/${project.id}#planning`)
  await page.locator('.titleline').getByRole('button', { name: 'Añadir fila' }).click()
  const concept = page.getByRole('textbox', { name: 'Concepto · 1' })
  await concept.fill(name)
  await concept.press('Enter')
  await action(page, 'Detalles de ' + name).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('wish')
  await modal.getByLabel('Precio unitario (EUR)').fill('129,50')
  const model = modal.getByRole('combobox', { name: 'Modelo 3D' })
  if (source === 'library') {
    const libraryId = await seedLibraryModel(page, baseURL!)
    await modal.getByRole('button', { name: 'Agregar desde mi biblioteca' }).click()
    await modal.getByRole('combobox', { name: 'Mis assets', exact: true }).selectOption(libraryId)
    await expect(modal.getByText(/compartís el modelo con los miembros/)).toBeVisible()
    const attached = page.waitForResponse(response => response.url().endsWith(`/api/projects/${project.id}/assets`) && response.request().method() === 'POST')
    await modal.getByRole('button', { name: 'Agregar al proyecto', exact: true }).click()
    const { asset } = await (await attached).json()
    expect(asset.id).not.toBe(libraryId)
    assetId = asset.id
    width = asset.dimensions[0]
    await expect(model).toHaveValue('asset:' + assetId)
    await expect(page.locator('canvas')).toHaveCount(0)
  } else await model.selectOption('asset:' + assetId)
  await modal.getByRole('button', { name: 'Probar en 3D' }).click()
  await modal.getByRole('combobox', { name: 'Reemplazar' }).selectOption('replace:k-sink')
  const canvas = modal.locator('canvas')
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  const inspect = (target = canvas) => target.evaluate(async element => {
    const module = performance.getEntriesByType('resource').find(entry => entry.name.includes('/@react-three_fiber.js'))
    if (!module) throw new Error('React Three Fiber module missing')
    const fiber = await import(/* @vite-ignore */ module.name)
    // The canvas enters the DOM before React Three Fiber creates its root.
    const root = fiber._roots.get(element)
    if (!root) return null
    const { gl, scene, camera } = root.store.getState()
    // OrbitControls can update the position and orientation between draws.
    // Read the last rendered pose without updating the camera from the test.
    const pose = camera.matrix.clone().compose(camera.position, camera.quaternion, camera.scale)
    if (camera.parent) pose.premultiply(camera.parent.matrixWorld)
    if (!pose.equals(camera.matrixWorld) || !gl.info.render.calls) return null
    const slot = scene.getObjectByName('k-sink')
    let vertices = 0
    slot?.traverse((node: Object3D) => {
      const mesh = node as Mesh
      if (mesh.isMesh && mesh.visible) vertices += mesh.geometry.attributes.position?.count ?? 0
    })
    return {
      vertices, scale: slot?.scale.toArray(), position: slot?.position.toArray(), rotation: slot?.rotation.y,
      camera: camera.matrixWorld.toArray() as number[], frame: gl.info.render.frame,
      contextLost: gl.getContext().isContextLost(),
    }
  })
  await expect.poll(async () => (await inspect())?.vertices ?? 0, { timeout: 30_000 }).toBeGreaterThan(100)
  const proposed = (await inspect())!
  expect(proposed.contextLost).toBe(false)
  expect(proposed.scale[0]).toBeCloseTo(.9 / width)
  await canvas.screenshot({ path: test.info().outputPath('proposal.png') })
  await action(page, 'Ver planta').click()
  await expect.poll(async () => {
    const view = await inspect()
    return !!view && view.frame > proposed.frame && view.camera.some((value, i) => value !== proposed.camera[i])
  }).toBe(true)
  const overview = (await inspect())!
  expect(overview.camera).not.toEqual(proposed.camera)
  await action(page, 'Quitar prueba').click()
  await expect.poll(async () => (await inspect())?.scale).toEqual([1, 1, 1])
  await expect.poll(async () => (await inspect())?.vertices ?? 0, { timeout: 30_000 }).toBeGreaterThan(100)
  const original = (await inspect())!
  expect(original.vertices).not.toBe(proposed.vertices)
  expect(original.position).toEqual(proposed.position)
  expect(original.rotation).toBe(proposed.rotation)
  expect(original.camera).toEqual(overview.camera)
  await canvas.screenshot({ path: test.info().outputPath('original.png') })
  await modal.getByRole('combobox', { name: 'Reemplazar' }).selectOption('replace:k-sink')
  await expect.poll(async () => (await inspect())?.camera).toEqual(proposed.camera)
  await expect.poll(async () => (await inspect())?.vertices).toBe(proposed.vertices)
  await modal.getByRole('button', { name: 'Conservar copia' }).click()
  // The dialog unmounts and the editor creates its own WebGL root. Verify
  // the copied fixture there before exercising the existing save deadline.
  const design = page.getByRole('region', { name: 'Diseñá tu departamento', exact: true }).locator('canvas').first()
  await expect(design).toBeVisible({ timeout: 30_000 })
  await expect.poll(async () => (await inspect(design))?.vertices ?? 0, { timeout: 30_000 }).toBeGreaterThan(100)
  expect((await inspect(design))?.contextLost).toBe(false)
  // Capture the response even if it arrives during the click. Start the
  // notification deadline only once the browser has dispatched the action.
  const statuses: number[] = []
  page.on('response', response => {
    if (response.request().method() === 'PUT' && new URL(response.url()).pathname === '/api/projects/' + project.id) {
      statuses.push(response.status())
    }
  })
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Cambios guardados.', { exact: true })).toBeVisible()
  expect(statuses).toEqual([200])
  await page.reload()
  await openLayouts(page)
  await expect(page.locator('.layoutPick')).toHaveCount(2)
  const saved = (await (await page.request.get('/api/projects/' + project.id)).json()).project
  const [base, copy] = saved.scene.editor.architectures[0].layouts
  expect(base.fixtures.find((entry: { id: string }) => entry.id === 'k-sink').assetId).toBe('sink-cabinet')
  expect(copy.fixtures.find((entry: { id: string }) => entry.id === 'k-sink')).toMatchObject({
    assetId, mobility: 'fixed', position: original.position, rotation: original.rotation,
  })
  expect(saved.planning.items[0]).toMatchObject({ name, status: 'wish', unitCents: 12950, model: { assetId } })
  if (source === 'library') {
    const cloned = await page.request.post(`/api/projects/${project.id}/clone`, { headers, data: {} })
    expect(cloned.status()).toBe(201)
    const { project: duplicate } = await cloned.json()
    const linked = duplicate.planning.items[0].model.assetId
    expect(linked).not.toBe(assetId)
    expect(duplicate.scene.fixtures.find((entry: { id: string }) => entry.id === 'k-sink').assetId).toBe(linked)
    expect((await page.request.get(`/api/projects/${duplicate.id}/assets/${linked}/files/model.glb`)).status()).toBe(200)
  }
  expect(errors).toEqual([])
})
