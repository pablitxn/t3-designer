import { action, currentLayout, duplicateLayout, inspectItem, selectLayout as chooseLayout } from './studio-helpers'
import { softwareWebGLArgs } from '../../../apps/web/playwright-webgl'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BoxGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { couchieDimensions, couchieModes, type CouchieMode } from '@t3-designer/asset-schema'
import { expect, test, type Page } from '@playwright/test'
import { defaultDesignCustomization, HomePlanSchema, ProjectSnapshotSchema, type Point2D, type ProjectSnapshot, type Wall } from '@t3-designer/scene-schema'
import type { Project } from '../../../apps/web/src/private/api'
import { previewScene } from '../../../apps/web/src/lib/preview-scene'
import { referencePosition } from '../../../apps/web/src/data/demo-preview'
import { rebuildApartmentGeometry, selectLayout } from '../../../apps/web/src/editor/model'
import { applySurvey, furnishedTemplate } from '../../../apps/web/src/private/survey/model'
import { starterSurvey } from '../../../apps/web/src/private/survey/starter'
import { buildWalkWorld, findWalkSpawn, initialWalkDoorStates, isWalkPositionFree } from '../../../apps/web/src/walkthrough/navigation'

test.use({
  locale: 'es-AR', viewport: { width: 1720, height: 1100 },
  // Continuous screencasts compete with explicit software WebGL screenshots.
  // Keep action/DOM/source traces and the full desktop/mobile PNGs below.
  trace: { mode: 'retain-on-failure', screenshots: false, snapshots: true, sources: true },
  launchOptions: { args: softwareWebGLArgs, ...(process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH } : {}) },
})

const projectId = 'ec426d26-dc06-49e5-bb2c-d6e8cb51d043'
const projectPath = `/app/projects/${projectId}`
const bundled = ProjectSnapshotSchema.parse(JSON.parse(readFileSync(new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8')))

// Minimal disconnected pads for CI. A local export directory exercises the
// same interaction with all four original GLBs without publishing private files.
function stackedPads() {
  const mesh = mergeGeometries([.09, .27].map(y => new BoxGeometry(2, .178, 1).translate(0, y, 0))).toNonIndexed()
  const { array, count } = mesh.getAttribute('position')
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  return {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'Upholstery', mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ name: 'Wine ribbed velour' }],
    buffers: [{ byteLength: bytes.length, uri: 'data:application/octet-stream;base64,' + bytes.toString('base64') }],
    bufferViews: [{ buffer: 0, byteLength: bytes.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count, type: 'VEC3', min: [-1, 0, -.5], max: [1, .36, .5] }],
  }
}

async function usePrivateInteractionCanvas(page: Page) {
  // Input/collision fixtures still render the real WebGL world, with its normal
  // lights and physics, but do not need desktop-sized rasterization. The public
  // furnished reference below separately covers the full desktop/mobile view.
  // Production CSP blocks inline style elements. Serve the fixture from the
  // same origin so preview and development use the same interaction viewport.
  await page.route('**/walk-interaction-fixture.css', route => route.fulfill({
    contentType: 'text/css',
    body: `
      .walk-stage { width: min(640px, 100%) !important; height: 480px !important; max-height: 480px !important; }
      .walk-overlay { padding: 12px !important; }
      .walk-start-card { padding: 16px !important; }
    `,
  }))
  await page.addInitScript(() => {
    const style = document.createElement('link')
    style.rel = 'stylesheet'
    style.href = '/walk-interaction-fixture.css'
    const install = () => {
      if (!document.documentElement) return false
      document.documentElement.append(style)
      return true
    }
    if (!install()) {
      const observer = new MutationObserver(() => { if (install()) observer.disconnect() })
      observer.observe(document, { childList: true })
    }
  })
}

async function mockProject(page: Page, role: Project['role'] = 'owner', empty = false, source: ProjectSnapshot = bundled, placements?: ProjectSnapshot['fixtures'], nativeSize = false) {
  if (!nativeSize) await usePrivateInteractionCanvas(page)
  const scene = structuredClone(source)
  // Private fixtures cover interior input, permissions and collision. Keep the
  // target building, apartment, furniture and lighting; neighbours and roads
  // are exercised by the furnished public reference below, not these controls.
  scene.buildings = scene.buildings.filter(building => building.isTarget)
  scene.roads = []
  scene.project = { id: projectId, name: 'Proyecto para recorrer' }
  scene.fixtures = placements ?? (empty ? [] : [{ ...scene.fixtures[0], position: [2, .015, 7] }])
  const alternative = structuredClone(scene.fixtures)
  if (alternative[0]) alternative[0].position[0] = 3
  scene.editor = {
    schemaVersion: 1, activeArchitectureId: 'architecture-original', architectures: [{
      id: 'architecture-original', name: 'Departamento original', apartment: structuredClone(scene.apartment),
      partitionWallIds: [], activeLayoutId: 'layout-original', layouts: [
        { id: 'layout-original', name: 'Distribución original', fixtures: structuredClone(scene.fixtures), customization: structuredClone(scene.customization) },
        { id: 'layout-alternate', name: 'Alternativa del invitado', fixtures: alternative, customization: structuredClone(scene.customization) },
      ],
    }],
  }
  const saved: Project & { scene: NonNullable<Project['scene']> } = { id: projectId, name: scene.project.name, notes: '', ownerId: 'walk-owner', role,
    revision: 1, createdAt: '2026-10-04T12:00:00Z', updatedAt: '2026-10-04T12:00:00Z', scene }
  const mutations: string[] = []
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (request.method() !== 'GET') {
      mutations.push(`${request.method()} ${path}`)
      return route.fulfill({ status: 500, json: { error: 'A walkthrough must not persist changes.' } })
    }
    if (path === '/api/me') return route.fulfill({ json: { user: { id: 'walk-owner', name: 'Walk designer', email: 'walk@example.test', role: 'user' } } })
    if (path === '/api/projects') return route.fulfill({ json: { projects: [saved] } })
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } })
    if (path === `/api/projects/${projectId}/members`) return route.fulfill({ json: { members: [] } })
    if (path === `/api/projects/${projectId}`) return route.fulfill({ json: { project: saved } })
    return route.fulfill({ status: 404, json: { error: `Unexpected request: ${request.method()} ${path}` } })
  })
  return { scene, saved, mutations }
}

function renovationScene() {
  const template = furnishedTemplate({ ...bundled, apartment: { ...bundled.apartment, id: 't3-template' } })
  const data = starterSurvey(template.apartment, 'Renovation trial', 'Example')
  data.projections = [{ id: 'example', label: 'Corner return', roomId: 'bedroom-1', side: 'left', depth: 32, length: 95,
    height: null, offset: data.inputs.largeDepth!.cm - 95, mounting: 'floor', source: 'Example' }]
  return selectLayout(applySurvey(template, data, 'visit'), 'current')
}

function interactiveDoorScene(): ProjectSnapshot {
  const scene = structuredClone(bundled)
  const perimeter: Point2D[] = [[0, 0], [8, 0], [8, 4], [0, 4]]
  scene.apartment.perimeter = perimeter
  scene.apartment.rooms = [
    { id: 'entrance', name: 'Antes de la puerta', polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], reportedArea: 16, color: '#e7ddca' },
    { id: 'beyond-door', name: 'Después de la puerta', polygon: [[4, 0], [8, 0], [8, 4], [4, 4]], reportedArea: 16, color: '#dce5d2' },
  ]
  scene.apartment.walls = perimeter.map((from, index): Wall => ({ id: `door-test-edge-${index}`, from, to: perimeter[(index + 1) % perimeter.length],
    height: 2.7, thickness: .1, kind: 'exterior', estimated: true }))
  scene.apartment.walls.push({ id: 'door-test-partition', from: [4, 0], to: [4, 4], height: 2.7, thickness: .1, kind: 'interior', estimated: true })
  scene.apartment.doors = [
    { id: 'door-test-entry', wallId: 'door-test-edge-3', offset: 2, width: 1.2, height: 2.1, hinge: 'start', opensToward: 1, appearance: 'passage', estimated: true, locationConfidence: 'schematic' },
    { id: 'door-test-panel', wallId: 'door-test-partition', offset: 1.3, width: 1.4, height: 2.1, hinge: 'start', opensToward: 1, appearance: 'panel', estimated: true, locationConfidence: 'schematic' },
  ]
  scene.apartment.windows = []
  delete scene.apartment.balcony
  delete scene.editor
  scene.fixtures = []
  scene.customization = defaultDesignCustomization()
  scene.customization.doors['door-test-panel'] = { style: 'panel', color: '#9baaaa', openness: 0 }
  scene.geometry.floor = { ...scene.geometry.floor, elevation: 0 }
  scene.geometry.ceiling = { ...scene.geometry.ceiling, elevation: 2.7 }
  scene.geometry = rebuildApartmentGeometry(scene)
  scene.geometry.contextSections.ceilingBase = scene.placement.floorElevation + 2.7
  return ProjectSnapshotSchema.parse(scene)
}

async function openEditor(page: Page) {
  await page.goto(projectPath)
  await expect(page.locator('.studioGrid')).toBeVisible({ timeout: 30_000 })
}

async function withoutWebGL(page: Page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: function (type: string, ...args: unknown[]) {
      if (/webgl/i.test(type)) return null
      return Reflect.apply(getContext, this, [type, ...args])
    } })
  })
}

async function openWalkSettings(page: Page) {
  await page.getByTestId('walkthrough').getByRole('button', { name: 'Preparar el paseo', exact: true }).click()
  const panel = page.getByRole('dialog', { name: 'Preparar el paseo', exact: true })
  await expect(panel).toBeVisible()
  return panel
}

async function closeWalkSettings(page: Page) {
  await page.getByRole('dialog', { name: 'Preparar el paseo', exact: true }).getByRole('button', { name: 'Cerrar ajustes', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Preparar el paseo', exact: true })).toHaveCount(0)
}

test('the public walkthrough has a direct route, WebGL fallback and a working return', async ({ page }) => {
  await withoutWebGL(page)
  await page.goto('/#walkthrough')
  const visit = page.getByTestId('walkthrough')
  await expect(visit.getByRole('heading', { name: 'Recorrido en primera persona' })).toBeVisible()
  await expect(visit.getByRole('status').filter({ hasText: 'El recorrido necesita WebGL 2.' })).toBeVisible()
  await expect(visit.locator('canvas')).toHaveCount(0)
  await expect(visit.getByRole('button', { name: /Entrar al departamento/ })).toHaveCount(0)
  await expect(visit.getByRole('dialog')).toHaveCount(0)
  await openWalkSettings(page)
  await expect(visit).toContainText('Departamento de referencia')
  await visit.getByRole('button', { name: /Volver al diseño/ }).click()
  await expect(visit).toHaveCount(0)
  await expect(page).not.toHaveURL(/#walkthrough$/)
  await page.getByRole('button', { name: 'Recorrido', exact: true }).click()
  await expect(page).toHaveURL(/#walkthrough$/)
  await expect(page.getByTestId('walkthrough')).toBeVisible()
})

test('an unsaved owner layout can be visited and returned to without saving or losing the draft', async ({ page }) => {
  await withoutWebGL(page)
  const server = await mockProject(page)
  await openEditor(page)
  await duplicateLayout(page, 'Paseo del borrador')
  const layout = await currentLayout(page)
  await inspectItem(page, 'k-fridge')
  await page.getByLabel('X (m)', { exact: true }).fill('3.2')
  await page.getByLabel('X (m)', { exact: true }).blur()
  await action(page, 'Recorrer').click()
  await expect(page).toHaveURL(new RegExp(`${projectPath}#walkthrough$`))
  const visit = page.getByTestId('walkthrough')
  await openWalkSettings(page)
  await expect(visit).toContainText('Paseo del borrador')
  await expect(visit).toContainText('Proyecto para recorrer')
  await visit.getByLabel('Hora local', { exact: true }).fill('08:30')
  await visit.getByRole('button', { name: /Volver al diseño/ }).click()
  expect(await currentLayout(page)).toBe(layout)
  await inspectItem(page, 'k-fridge')
  await expect(page.getByLabel('X (m)', { exact: true })).toHaveValue('3.2')
  await expect(page.getByRole('button', { name: 'Guardar cambios', exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: /Deshacer$/ })).toBeEnabled()
  expect(server.mutations).toEqual([])
  expect(server.saved.scene.fixtures[0].position[0]).toBe(2)
  expect(server.saved.scene.editor!.architectures[0].activeLayoutId).toBe('layout-original')
})

test('a viewer visits the selected alternative and browser Back retains that selection without writes', async ({ page }) => {
  await withoutWebGL(page)
  const server = await mockProject(page, 'viewer')
  await openEditor(page)
  await chooseLayout(page, 'layout-alternate')
  await action(page, 'Recorrer').click()
  await openWalkSettings(page)
  await expect(page.getByTestId('walkthrough')).toContainText('Alternativa del invitado')
  await page.goBack()
  await expect(page.getByTestId('walkthrough')).toHaveCount(0)
  expect(await currentLayout(page)).toBe('layout-alternate')
  await inspectItem(page, 'k-fridge')
  await expect(page.getByLabel('X (m)', { exact: true })).toHaveValue('3')
  await expect(page.getByLabel('X (m)', { exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Guardar cambios', exact: true })).toHaveCount(0)
  expect(server.mutations).toEqual([])
  expect(server.saved.scene.editor!.architectures[0].activeLayoutId).toBe('layout-original')
})

test('renovation previews keep room choices local and support a narrow screen without WebGL', async ({ page }) => {
  await withoutWebGL(page)
  await page.setViewportSize({ width: 375, height: 812 })
  const server = await mockProject(page, 'viewer', true, renovationScene(), [], true)
  await openEditor(page)
  await action(page, 'Remodelar').click()
  await expect(page).toHaveURL(new RegExp(projectPath + '#renovations$'))
  const visit = page.getByTestId('walkthrough')
  const controls = visit.getByRole('complementary')
  const rooms = visit.getByRole('navigation', { name: 'Ambientes para remodelar' })
  const kitchen = action(page, 'Cocina')
  await expect(action(page, 'Baño')).toHaveAttribute('aria-pressed', 'true')
  await expect(controls.getByRole('button', { name: 'Revisar' })).toBeDisabled()
  await action(page, 'Salvia').click()
  await expect(visit.getByRole('status')).toContainText('WebGL 2')
  await kitchen.click()
  await action(page, 'Arcilla').click()
  await action(page, 'Habitación 2').click()
  await action(page, 'Nogal').click()
  const fill = (id: string) => visit.locator('.walk-map [data-room-id="' + id + '"]').getAttribute('fill')
  expect(await fill('kitchen')).toBe('#e39876')
  expect(await fill('bedroom-2')).toBe('#966449')
  expect(await fill('bathroom')).toBe('#78ae99')
  await action(page, 'Revisar (3)').click()
  await expect(action(page, 'Guardar como nueva distribución')).toBeDisabled()
  await expect(action(page, 'Llevar a la planilla como ideas')).toBeDisabled()
  await page.keyboard.press('Escape')
  await kitchen.click()
  await expect(action(page, 'Arcilla')).toHaveAttribute('aria-pressed', 'true')
  await action(page, 'Restablecer').click()
  expect(await fill('kitchen')).not.toBe('#e39876')
  expect(await fill('bedroom-2')).toBe('#966449')
  await expect(rooms.locator('button')).toHaveCount(5)
  expect(await visit.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(visit.getByTestId('walk-stage')).toBeInViewport({ ratio: .99 })
  await expect(controls).toBeInViewport({ ratio: .99 })
  await expect(kitchen).toHaveAttribute('aria-pressed', 'true')
  await expect(action(page, 'Revisar (2)')).toBeVisible()
  await page.goBack()
  await expect(visit).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0)
  expect(server.mutations).toEqual([])
})

test('a remodel can send priced and unpriced ideas to the sheet without changing the layout or duplicating entries', async ({ page }) => {
  await withoutWebGL(page)
  const scene = renovationScene()
  const server = await mockProject(page, 'owner', false, scene, scene.fixtures, true)
  const original = structuredClone(server.saved.scene)
  const writes: Project[] = []
  await page.route('**/api/projects/' + projectId, async route => {
    if (route.request().method() !== 'PUT') return route.fallback()
    const body = route.request().postDataJSON()
    server.saved.planning = HomePlanSchema.parse(body.planning)
    expect(body).not.toHaveProperty('scene')
    server.saved.revision++
    writes.push(structuredClone(server.saved))
    return route.fulfill({ json: { project: server.saved } })
  })
  await page.goto(projectPath + '#renovations')
  await page.getByRole('switch', { name: 'Espejo con luz' }).click()
  await action(page, 'Cocina').click()
  await action(page, 'Arcilla').click()
  await action(page, 'Revisar (2)').click()
  const price = page.getByLabel(/^Precio unitario · Piso/)
  const transfer = action(page, 'Llevar a la planilla como ideas')
  await price.fill('-1')
  await expect(transfer).toBeDisabled()
  await price.fill('24,15')
  await transfer.click()
  await expect(page).toHaveURL(/#planning$/)
  expect(writes).toEqual([])
  await page.getByRole('button', { name: /^Remodelar Hay cambios de remodelación/ }).click()
  await expect(action(page, 'Cocina')).toHaveAttribute('aria-pressed', 'true')
  await action(page, 'Revisar (2)').click()
  await expect(price).toBeDisabled()
  await transfer.click()
  await expect(page).toHaveURL(/#planning$/)
  await action(page, 'Guardar cambios').click()
  await expect.poll(() => writes.length).toBe(1)
  const items = writes[0].planning!.items
  expect(items).toHaveLength(2)
  expect(items.find(row => row.room === 'Cocina')).toMatchObject({ status: 'wish', unitCents: 2415, unit: 'm²',
    quantityMillis: Math.round(scene.apartment.rooms.find(room => room.id === 'kitchen')!.reportedArea * 1000) })
  expect(items.find(row => row.room === 'Baño')).toMatchObject({ status: 'wish', unitCents: null, quantityMillis: 1000 })
  expect(writes[0].scene!.editor).toEqual(original.editor)
  expect(writes[0].scene!.fixtures).toEqual(original.fixtures)
  expect(writes[0].scene!.customization).toEqual(original.customization)
  await expect(action(page, 'Guardar cambios')).toBeDisabled()
  page.once('dialog', confirm => { void confirm.accept() })
  await page.reload()
  const mirrorId = items.find(row => row.room === 'Baño')!.id
  await expect(page.locator('input[data-row="' + mirrorId + '"][data-col="name"]')).toHaveValue('Espejo con luz')
  expect(server.mutations).toEqual([])
})

test('applying a renovation creates an undoable layout and only saves the chosen changes on explicit save', async ({ page }) => {
  await withoutWebGL(page)
  const scene = renovationScene()
  const server = await mockProject(page, 'owner', false, scene, scene.fixtures, true)
  const writes: ProjectSnapshot[] = []
  await page.route('**/api/projects/' + projectId, async route => {
    if (route.request().method() !== 'PUT') return route.fallback()
    const saved = ProjectSnapshotSchema.parse(route.request().postDataJSON().scene)
    server.saved.scene = saved
    server.saved.revision++
    writes.push(saved)
    return route.fulfill({ json: { project: server.saved } })
  })
  await openEditor(page)
  const launch = action(page, 'Remodelar')
  await launch.click()
  const toggle = (name: string) => page.getByRole('switch', { name, exact: true })
  const mirror = toggle('Espejo con luz')
  const terrazzo = toggle('Mesada de terrazo')
  const wardrobe = toggle('Armario a medida')
  await expect(action(page, 'Revisar')).toBeDisabled()
  await expect(mirror).not.toBeChecked()
  await mirror.click()
  await terrazzo.click()
  await expect(mirror).toBeChecked()
  await expect(terrazzo).toBeChecked()
  await action(page, 'Habitación 1').click()
  await wardrobe.click()
  await action(page, 'Cocina').click()
  await expect(terrazzo).not.toBeChecked()
  await action(page, 'Arcilla').click()
  await action(page, 'Revisar (4)').click()
  await expect(page.locator('.reviewChanges .renLine')).toHaveCount(4)
  await action(page, 'Guardar como nueva distribución').click()
  await expect(page.locator('.project-id small')).toContainText('Remodelación 1')
  await expect(page.getByText(/Guardá los cambios para conservar/)).toBeVisible()
  const changed = await currentLayout(page)
  await action(page, 'Deshacer').click()
  expect(await currentLayout(page)).toBe('layout-original')
  await action(page, 'Rehacer').click()
  expect(await currentLayout(page)).toBe(changed)
  expect(writes).toHaveLength(0)
  const save = page.getByRole('button', { name: 'Guardar cambios' })
  await save.click()
  await expect(save).toBeDisabled()
  await expect.poll(() => writes.length).toBe(1)
  const saved = writes[0]
  expect(saved.fixtures).toEqual(scene.fixtures)
  expect(saved.customization?.renovations).toEqual({ ...scene.customization?.renovations, backlitMirror: true, bathroomTerrazzo: true, wardrobe: true })
  expect(!!saved.customization?.renovations?.kitchenTerrazzo).toBe(false)
  expect(saved.customization?.floors.kitchen.color).toBe('#e39876')
  expect(saved.editor!.architectures[0].layouts).toHaveLength(3)
  expect(saved.editor!.architectures[0].layouts[0].customization).toEqual(scene.customization)
  await page.reload()
  await launch.click()
  await expect(mirror).toBeChecked()
  await expect(action(page, 'Revisar')).toBeDisabled()
  await action(page, 'Cocina').click()
  await expect(terrazzo).not.toBeChecked()
  await action(page, 'Habitación 1').click()
  await expect(wardrobe).toBeChecked()
  expect(server.mutations).toEqual([])
})

test('walkthrough settings overlay stays inside the viewer on mobile and in native fullscreen', async ({ page }) => {
  await withoutWebGL(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#walkthrough')
  const visit = page.getByTestId('walkthrough')
  const settingsButton = visit.getByRole('button', { name: 'Preparar el paseo', exact: true })
  await expect(settingsButton).toHaveAttribute('aria-expanded', 'false')
  await expect(visit.getByRole('dialog')).toHaveCount(0)
  const panel = await openWalkSettings(page)
  expect(await panel.evaluate(element => !!element.closest('[data-testid="walk-stage"]'))).toBe(true)
  await expect(settingsButton).toHaveAttribute('aria-expanded', 'true')
  const stageBounds = await page.getByTestId('walk-stage').boundingBox()
  const panelBounds = await panel.boundingBox()
  expect(panelBounds!.x).toBeGreaterThanOrEqual(stageBounds!.x)
  expect(panelBounds!.x + panelBounds!.width).toBeLessThanOrEqual(stageBounds!.x + stageBounds!.width)
  expect(panelBounds!.y + panelBounds!.height).toBeLessThanOrEqual(stageBounds!.y + stageBounds!.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await panel.getByLabel('Hora local', { exact: true }).fill('08:30')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(settingsButton).toBeFocused()
  await expect(visit).toHaveAttribute('data-active', 'false')
  await openWalkSettings(page)
  await expect(panel.getByLabel('Hora local', { exact: true })).toHaveValue('08:30')
  await visit.getByRole('button', { name: 'Pantalla completa', exact: true }).click()
  await expect.poll(() => visit.evaluate(element => document.fullscreenElement === element)).toBe(true)
  await expect(panel).toBeVisible()
  await expect(visit.getByRole('button', { name: 'Salir de pantalla completa', exact: true })).toBeVisible()
  await closeWalkSettings(page)
  await visit.getByRole('button', { name: 'Salir de pantalla completa', exact: true }).click()
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
})

async function mapPose(page: Page) {
  const transform = await page.locator('.walk-map > g').getAttribute('transform')
  const parts = transform?.match(/translate\(([^ ]+) ([^)]+)\) rotate\(([^)]+)\)/)
  if (!parts) throw new Error(`Missing walkthrough pose: ${transform}`)
  return { x: Number(parts[1]), z: Number(parts[2]), degrees: Number(parts[3]), transform }
}

async function feetOffset(page: Page) {
  const value = await page.locator('.walk-map').getAttribute('data-feet-offset')
  if (value === null) throw new Error('The walkthrough has not published its vertical position')
  return Number(value)
}

async function cameraPitch(page: Page) {
  const value = await page.locator('.walk-map').getAttribute('data-pitch')
  if (value === null) throw new Error('The walkthrough has not published its camera pitch')
  return Number(value)
}

async function settlePose(page: Page) {
  // The minimap is published at 10 Hz. Wait for rendered frames as well as
  // elapsed time, since software WebGL can take longer than 250 ms per frame.
  await page.evaluate(() => new Promise<void>(resolve => {
    const after = performance.now() + 150
    let frames = 0
    const next = () => {
      frames += 1
      if (frames >= 4 && performance.now() >= after) resolve()
      else requestAnimationFrame(next)
    }
    requestAnimationFrame(next)
  }))
}

test.describe('software WebGL walkthrough', { tag: '@webgl' }, () => {
  // CPU-only Chromium can spend seconds per rendered frame. Keep frame/distance
  // assertions intact while budgeting the complete input sequence separately.
  test.setTimeout(process.env.CI ? 300_000 : 90_000)
  test('renovation changes and lens controls preserve the live camera and leave the editor unchanged', async ({ page }) => {
    const scene = renovationScene()
    const server = await mockProject(page, 'owner', false, scene, scene.fixtures)
    await page.goto(projectPath + '#renovations')
    const visit = page.getByTestId('walkthrough')
    await expect(visit.getByTestId('walk-stage')).toHaveCSS('max-height', '480px')
    await expect(visit.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    const bathroom = await mapPose(page)
    const cabinet = visit.locator('.walk-map [data-fixture-id="bedroom-wardrobe"]')
    await expect(cabinet).toHaveCount(0)
    await action(page, 'Habitación 1').click()
    await expect.poll(async () => (await mapPose(page)).transform).not.toBe(bathroom.transform)
    const bedroom = await mapPose(page)
    const wardrobe = page.getByRole('switch', { name: 'Armario a medida' })
    await wardrobe.click()
    await expect(cabinet).toHaveCount(1)
    await settlePose(page)
    expect(await mapPose(page)).toEqual(bedroom)
    await wardrobe.click()
    await expect(cabinet).toHaveCount(0)
    await action(page, 'Cocina').click()
    await expect.poll(async () => (await mapPose(page)).transform).not.toBe(bedroom.transform)
    await action(page, 'Arcilla').click()
    await action(page, 'Baño').click()
    await expect.poll(async () => (await mapPose(page)).transform).toBe(bathroom.transform)
    const zoom = action(page, 'Restablecer zoom')
    await action(page, 'Acercar').click()
    await expect(zoom).not.toHaveText('100%')
    await action(page, 'Restablecer encuadre').click()
    await expect(zoom).toHaveText('100%')
    await action(page, 'Explorar').click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    await page.keyboard.press('Escape')
    await expect(visit).toHaveAttribute('data-active', 'false')
    await settlePose(page)
    const paused = await mapPose(page), pitch = await cameraPitch(page)
    await action(page, 'Acercar').click()
    await settlePose(page)
    expect(await mapPose(page)).toEqual(paused)
    expect(await cameraPitch(page)).toBe(pitch)
    await action(page, 'Continuar recorrido').click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    await settlePose(page)
    expect(await mapPose(page)).toEqual(paused)
    await page.keyboard.press('Escape')
    await action(page, 'Revisar (1)').click()
    await action(page, 'Descartar borrador').click()
    await action(page, 'Sí, descartar cambios').click()
    await expect(action(page, 'Revisar')).toBeDisabled()
    await action(page, 'Diseño').click()
    await expect(action(page, 'Guardar cambios')).toBeDisabled()
    expect(await currentLayout(page)).toBe('layout-original')
    expect(server.mutations).toEqual([])
  })
  test('opening the viewer settings pauses held movement and closing preserves the current visit', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied for fallback coverage', 'NotAllowedError'))
    })
    const server = await mockProject(page, 'owner', true, interactiveDoorScene())
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    await expect(page.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    const origin = await mapPose(page)
    await visit.getByRole('button', { name: /Entrar al departamento/ }).click()
    await page.keyboard.down('w')
    await expect.poll(async () => (await mapPose(page)).x).toBeGreaterThan(origin.x + .2)
    await openWalkSettings(page)
    await expect(visit).toHaveAttribute('data-active', 'false')
    await settlePose(page)
    const paused = await mapPose(page)
    await settlePose(page)
    expect((await mapPose(page)).transform).toBe(paused.transform)
    await visit.getByLabel('Controles en pantalla', { exact: true }).check()
    await page.keyboard.press('Escape')
    await expect(visit.getByRole('dialog')).toHaveCount(0)
    await expect(visit).toHaveAttribute('data-active', 'false')
    await expect(visit.getByRole('button', { name: 'Preparar el paseo', exact: true })).toBeFocused()
    await page.keyboard.up('w')
    await visit.getByRole('button', { name: /Continuar recorrido/ }).click()
    await settlePose(page)
    expect((await mapPose(page)).transform).toBe(paused.transform)
    await expect(visit.getByRole('button', { name: 'Avanzar', exact: true })).toBeVisible()
    expect(server.mutations).toEqual([])
  })
  test('keyboard, mouse hover fallback, collision boundaries and pause/resume work in the rendered scene', async ({ page }, testInfo) => {
    // Preserve movement thresholds while allowing several software-rendered
    // frames to reach the minimap on CI; ordinary DOM assertions stay unchanged.
    const rendered = expect.configure({ timeout: process.env.CI ? 15_000 : 5_000 })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied for fallback coverage', 'NotAllowedError'))
    })
    const server = await mockProject(page, 'owner', true)
    const world = buildWalkWorld(server.scene, initialWalkDoorStates(server.scene))
    await openEditor(page)
    await action(page, 'Recorrer').click()
    const visit = page.getByTestId('walkthrough')
    const canvas = visit.locator('canvas')
    await expect(canvas).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    expect(await canvas.evaluate(element => Boolean((element as HTMLCanvasElement).getContext('webgl2')))).toBe(true)
    const entrance = await mapPose(page)
    await visit.getByRole('button', { name: /Entrar al departamento/ }).click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull()

    // The entrance leaf and exterior boundary are immediately behind the spawn.
    // Backward walking must stay clear of both, even if no movement is possible.
    await page.keyboard.down('s')
    await page.waitForTimeout(650)
    await page.keyboard.up('s')
    await settlePose(page)
    const boundary = await mapPose(page)
    expect(Math.hypot(boundary.x - entrance.x, boundary.z - entrance.z)).toBeLessThan(.25)
    expect(isWalkPositionFree(world, [boundary.x, boundary.z])).toBe(true)

    await page.keyboard.down('w')
    await rendered.poll(async () => Math.hypot((await mapPose(page)).x - boundary.x, (await mapPose(page)).z - boundary.z)).toBeGreaterThan(.2)
    await page.keyboard.press('Escape')
    await expect(visit).toHaveAttribute('data-active', 'false')
    await settlePose(page)
    const paused = await mapPose(page)
    const pausedRect = (await canvas.boundingBox())!
    await page.mouse.move(pausedRect.x + 20, pausedRect.y + 20)
    await page.mouse.move(pausedRect.x + 180, pausedRect.y + 50, { steps: 4 })
    await settlePose(page)
    expect((await mapPose(page)).transform).toBe(paused.transform)
    await visit.getByRole('button', { name: /Continuar recorrido/ }).click()
    await settlePose(page)
    expect((await mapPose(page)).transform).toBe(paused.transform)
    await page.keyboard.up('w')

    // Arrow keys look around without translating; WASD movement above remains
    // independent of the camera's keyboard look controls.
    const keyboardOrigin = await mapPose(page)
    for (const [key, direction] of [['ArrowLeft', -1], ['ArrowRight', 1]] as const) {
      const before = await mapPose(page)
      await page.keyboard.down(key)
      await rendered.poll(async () => direction * ((await mapPose(page)).degrees - before.degrees)).toBeGreaterThan(4)
      await page.keyboard.up(key)
      await settlePose(page)
      const after = await mapPose(page)
      expect([after.x, after.z]).toEqual([keyboardOrigin.x, keyboardOrigin.z])
    }
    for (const [key, direction] of [['ArrowUp', 1], ['ArrowDown', -1]] as const) {
      const beforePitch = await cameraPitch(page)
      const before = await mapPose(page)
      await page.keyboard.down(key)
      await rendered.poll(async () => direction * ((await cameraPitch(page)) - beforePitch)).toBeGreaterThan(.06)
      await page.keyboard.up(key)
      await settlePose(page)
      const after = await mapPose(page)
      expect([after.x, after.z]).toEqual([keyboardOrigin.x, keyboardOrigin.z])
      expect(after.degrees).toBeCloseTo(before.degrees, 6)
    }

    const rect = (await canvas.boundingBox())!
    await page.mouse.move(rect.x + rect.width * .45, rect.y + rect.height * .45)
    await settlePose(page)
    const enteredCanvas = await mapPose(page)
    await page.mouse.move(rect.x + rect.width * .45 + 120, rect.y + rect.height * .45 + 30, { steps: 8 })
    await rendered.poll(async () => Math.abs((await mapPose(page)).degrees - enteredCanvas.degrees)).toBeGreaterThan(5)
    await page.mouse.move(rect.x - 10, rect.y + rect.height * .45)
    await settlePose(page)
    const outsideCanvas = await mapPose(page)
    await page.mouse.move(rect.x + rect.width * .75, rect.y + rect.height * .3)
    await settlePose(page)
    expect((await mapPose(page)).degrees).toBeCloseTo(outsideCanvas.degrees, 6)
    await page.mouse.move(rect.x + rect.width * .75 + 20, rect.y + rect.height * .3)
    await rendered.poll(async () => Math.abs((await mapPose(page)).degrees - outsideCanvas.degrees)).toBeGreaterThan(1)

    await page.keyboard.down('ArrowRight')
    const beforeTurn = await mapPose(page)
    await rendered.poll(async () => Math.abs((await mapPose(page)).degrees - beforeTurn.degrees)).toBeGreaterThan(5)
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await expect(visit).toHaveAttribute('data-active', 'false')
    await settlePose(page)
    const blurred = await mapPose(page)
    await visit.getByRole('button', { name: /Continuar recorrido/ }).click()
    await settlePose(page)
    expect((await mapPose(page)).transform).toBe(blurred.transform)
    await page.keyboard.up('ArrowRight')
    expect(isWalkPositionFree(world, [blurred.x, blurred.z])).toBe(true)
    const screenshot = '/tmp/t3-walkthrough-active.png'
    await page.screenshot({ path: screenshot, fullPage: true })
    await testInfo.attach('walkthrough-active', { path: screenshot, contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await openWalkSettings(page)
    await visit.getByLabel('Controles en pantalla', { exact: true }).check()
    await closeWalkSettings(page)
    await visit.getByRole('button', { name: /Continuar recorrido/ }).click()
    const forwardControl = visit.getByRole('button', { name: 'Avanzar', exact: true })
    await forwardControl.scrollIntoViewIfNeeded()
    const forwardRect = (await forwardControl.boundingBox())!
    const beforeHold = await mapPose(page)
    await page.mouse.move(forwardRect.x + forwardRect.width / 2, forwardRect.y + forwardRect.height / 2)
    await page.mouse.down()
    await rendered.poll(async () => Math.hypot((await mapPose(page)).x - beforeHold.x, (await mapPose(page)).z - beforeHold.z)).toBeGreaterThan(.08)
    await page.mouse.up()
    await settlePose(page)
    const afterHold = await mapPose(page)
    await settlePose(page)
    expect((await mapPose(page)).transform).toBe(afterHold.transform)
    expect(isWalkPositionFree(world, [afterHold.x, afterHold.z])).toBe(true)
    await page.keyboard.press('Escape')
    await visit.getByRole('button', { name: /Volver al diseño/ }).click()
    await expect(page.locator('.studioGrid')).toBeVisible({ timeout: 30_000 })
    expect(server.mutations).toEqual([])
    expect(errors).toEqual([])
  })

  test('E and the on-screen action open and close a placed appliance without saving or moving a visitor', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied for interaction coverage', 'NotAllowedError'))
    })
    const scene = interactiveDoorScene()
    const { position: [x, z] } = findWalkSpawn(buildWalkWorld(scene))!
    const fridge = bundled.fixtures.find(item => item.assetId === 'fridge-freezer')!
    const server = await mockProject(page, 'viewer', false, scene, [
      { ...fridge, position: [x + 1.65, .015, z], rotation: -Math.PI / 2, roomId: 'entrance' },
    ])
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    const button = visit.getByTestId('walk-fixture')
    await expect(visit.locator('canvas')).toBeVisible({ timeout: 30_000 })
    await expect(visit.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    await visit.getByRole('button', { name: /Entrar al departamento/ }).click({ timeout: 30_000 })
    await expect(visit).toHaveAttribute('data-active', 'true')
    await expect(button).toHaveAttribute('data-fixture-id', fridge.id, { timeout: 30_000 })
    await expect(button).toHaveAccessibleName('Abrir heladera')
    const start = await mapPose(page)
    await page.keyboard.down('e')
    await expect(button).toHaveAttribute('data-open', 'true')
    await page.keyboard.down('e')
    await settlePose(page)
    await page.keyboard.up('e')
    await expect(button).toHaveAccessibleName('Cerrar heladera')
    await button.click()
    await expect(button).toHaveAttribute('data-open', 'false')
    await expect(button).toHaveAccessibleName('Abrir heladera')
    expect((await mapPose(page)).transform).toEqual(start.transform)
    expect(server.mutations).toEqual([])
  })

  const exportsDir = process.env.T3_COUCHIE_EXPORTS
  const startModes: readonly CouchieMode[] = exportsDir ? couchieModes : ['single']
  for (const initial of startModes) test(`Couchie cycles from ${initial} with E and the on-screen button without saving`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied for interaction coverage', 'NotAllowedError'))
    })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const scene = interactiveDoorScene()
    const { position: [x, z] } = findWalkSpawn(buildWalkWorld(scene))!
    const url = '/models/interaction-couchie.glb'
    const asset = { ...scene.assets[0], id: 'convertible', label: 'Sofá del estudio', url, dimensions: [...couchieDimensions[initial]] as [number, number, number] }
    scene.assets.push(asset)
    const server = await mockProject(page, 'viewer', false, scene, [
      { ...bundled.fixtures[0], id: 'couch', assetId: asset.id, label: asset.label, position: [x + 2.4 - asset.dimensions[2] / 2, 0, z], rotation: -Math.PI / 2, roomId: 'entrance' },
    ])
    await page.route('**' + url, route => route.fulfill(exportsDir ? { path: join(exportsDir, initial, 'model.glb') } : { json: stackedPads() }))
    await page.goto(projectPath + '#walkthrough')
    const visit = page.getByTestId('walkthrough'), button = visit.getByTestId('walk-fixture')
    const canvas = visit.locator('canvas')
    await expect(visit.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    // Start from the keyboard so entering the canvas cannot steer the
    // visitor before the controlled drag, even on a slow first frame.
    await visit.getByRole('button', { name: /Entrar al departamento/ }).press('Enter', { timeout: 30_000 })
    await expect(visit).toHaveAttribute('data-active', 'true')
    await settlePose(page)
    const bounds = (await canvas.boundingBox())!
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 55)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 395)
    await page.mouse.up()
    await expect.poll(() => cameraPitch(page)).toBeCloseTo(-.748, 2)
    await expect(button).toHaveAttribute('data-fixture-id', 'couch', { timeout: 15_000 })
    const start = await mapPose(page)
    for (let i = 0; i < couchieModes.length; i++) {
      const current = couchieModes[(couchieModes.indexOf(initial) + i) % 4]
      const next = couchieModes[(couchieModes.indexOf(current) + 1) % 4]
      await expect(button).toHaveAttribute('data-mode', current)
      await expect(button).toHaveAttribute('data-next-mode', next)
      await expect(button).toHaveAccessibleName(/^Cambiar a /)
      await expect(button).toBeEnabled()
      if (exportsDir) {
        await settlePose(page)
        await visit.getByTestId('walk-stage').screenshot({ path: info.outputPath(initial + '-' + current + '.png') })
      }
      if (i === 3) await button.click()
      else await page.keyboard.press('e')
      await expect(button).toHaveAttribute('data-mode', next)
    }
    await expect(button).toHaveAttribute('data-mode', initial)
    expect((await mapPose(page)).transform).toEqual(start.transform)
    expect(server.mutations).toEqual([])
    expect(errors).toEqual([])
  })

  test('E operates a nearby door once per press, changes passage collision and resets only local door state', async ({ page }) => {
    const walking = expect.configure({ timeout: process.env.CI ? 60_000 : 15_000 })
    await page.setViewportSize({ width: 1280, height: 900 })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied for interaction coverage', 'NotAllowedError'))
    })
    const server = await mockProject(page, 'owner', true, interactiveDoorScene())
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    const canvas = visit.locator('canvas')
    const interact = visit.getByTestId('walk-interact')
    const leaf = visit.locator('.walk-map [data-door-id="door-test-panel"]')
    await expect(canvas).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    await expect(leaf).toHaveAttribute('data-openness', '0')
    await visit.getByRole('button', { name: /Entrar al departamento/ }).click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    await expect(canvas).toBeFocused()
    await settlePose(page)
    await expect(interact).toHaveCount(0)
    await page.keyboard.down('w')
    // The leaf opens toward this room. Stop within its two-metre interaction
    // range but outside the swept leaf and body radius, before testing toggles.
    await walking.poll(async () => (await mapPose(page)).x, { intervals: [50] }).toBeGreaterThan(2.15)
    await page.keyboard.up('w')
    await settlePose(page)
    await expect(interact).toHaveAttribute('data-door-id', 'door-test-panel')
    await expect(interact).toHaveAttribute('data-door-open', 'false')
    await expect(interact).toContainText('Abrir puerta')
    const beforeToggle = await mapPose(page)
    expect(beforeToggle.x).toBeLessThan(2.4)
    await expect(visit.getByText('Dejá espacio para mover la puerta.', { exact: true })).toHaveCount(0)
    await page.keyboard.down('e')
    await expect(leaf).toHaveAttribute('data-openness', '1')
    await page.keyboard.down('e')
    await settlePose(page)
    await expect(leaf).toHaveAttribute('data-openness', '1')
    expect((await mapPose(page)).transform).toBe(beforeToggle.transform)
    await page.keyboard.up('e')
    // The entry aligns the ray near the hinge, keeping either leaf orientation
    // targetable while the player remains outside the swept opening arc.
    await expect(interact).toHaveAttribute('data-door-open', 'true')
    await expect(interact).toContainText('Cerrar puerta')
    await page.keyboard.press('e')
    await expect(leaf).toHaveAttribute('data-openness', '0')
    expect((await mapPose(page)).transform).toBe(beforeToggle.transform)

    // Strafe to the middle of the doorway, then prove its closed leaf blocks
    // walking before opening the same door and crossing the same path.
    await page.keyboard.down('d')
    await walking.poll(async () => (await mapPose(page)).z, { intervals: [50] }).toBeGreaterThan(1.95)
    await page.keyboard.up('d')
    await page.keyboard.down('w')
    await walking.poll(async () => (await mapPose(page)).x, { intervals: [50] }).toBeGreaterThan(3.7)
    await settlePose(page)
    await page.keyboard.up('w')
    await settlePose(page)
    const blocked = await mapPose(page)
    expect(blocked.x).toBeLessThan(3.82)
    await expect(interact).toHaveAttribute('data-door-open', 'false')
    await expect(visit.getByRole('status')).toHaveText('Dejá espacio para mover la puerta.')
    await page.keyboard.press('e')
    await settlePose(page)
    await expect(leaf).toHaveAttribute('data-openness', '0')
    expect((await mapPose(page)).transform).toBe(blocked.transform)
    // The closed leaf blocked our walk, and its opening arc must also reject
    // a toggle through the visitor. Step back beyond the swing before opening.
    await page.keyboard.down('s')
    await walking.poll(async () => (await mapPose(page)).x, { intervals: [50] }).toBeLessThan(2.5)
    await page.keyboard.up('s')
    await settlePose(page)
    const clearOfSwing = await mapPose(page)
    await expect(interact).toHaveAttribute('data-door-id', 'door-test-panel')
    await expect(visit.getByText('Dejá espacio para mover la puerta.', { exact: true })).toHaveCount(0)
    await page.keyboard.press('e')
    await expect(leaf).toHaveAttribute('data-openness', '1')
    expect((await mapPose(page)).transform).toBe(clearOfSwing.transform)
    await page.keyboard.press('Escape')
    await expect(visit).toHaveAttribute('data-active', 'false')
    await visit.locator('canvas').focus()
    await page.keyboard.press('e')
    await settlePose(page)
    await expect(leaf).toHaveAttribute('data-openness', '1')
    await visit.getByRole('button', { name: /Continuar recorrido/ }).click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    await expect(canvas).toBeFocused()
    await settlePose(page)
    await page.keyboard.down('w')
    await walking.poll(async () => (await mapPose(page)).x).toBeGreaterThan(4.4)
    await page.keyboard.up('w')
    await page.keyboard.press('Escape')
    await openWalkSettings(page)
    await visit.getByRole('button', { name: /Volver al inicio/ }).click()
    await expect(leaf).toHaveAttribute('data-openness', '0')
    await expect.poll(async () => (await mapPose(page)).x).toBeLessThan(1)
    expect(server.saved.scene.customization!.doors['door-test-panel'].openness).toBe(0)
    expect(server.mutations).toEqual([])
    expect(errors).toEqual([])
  })

  test('Space jumps once per press, lands, respects pause and supports the on-screen jump button', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied for fallback coverage', 'NotAllowedError'))
    })
    const server = await mockProject(page, 'owner', true)
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    await expect(visit.locator('canvas')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    await openWalkSettings(page)
    await visit.getByRole('combobox', { name: 'Punto de inicio', exact: true }).selectOption('living')
    await visit.getByLabel('Controles en pantalla', { exact: true }).check()
    await closeWalkSettings(page)
    await visit.getByRole('button', { name: /Entrar al departamento/ }).click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    await expect(page.locator('.walk-map')).toHaveAttribute('data-grounded', 'true')
    await page.keyboard.down('Space')
    await expect.poll(() => feetOffset(page)).toBeGreaterThan(.05)
    await expect(page.locator('.walk-map')).toHaveAttribute('data-grounded', 'false')
    await expect.poll(() => feetOffset(page), { timeout: process.env.CI ? 60_000 : 15_000 }).toBe(0)
    await expect(page.locator('.walk-map')).toHaveAttribute('data-grounded', 'true')
    // A repeated keydown while Space is still held must not queue another jump.
    await page.keyboard.down('Space')
    await settlePose(page)
    await settlePose(page)
    expect(await feetOffset(page)).toBe(0)
    await page.keyboard.up('Space')
    await page.keyboard.press('Escape')
    await expect(visit).toHaveAttribute('data-active', 'false')
    await visit.locator('canvas').focus()
    await page.keyboard.press('Space')
    await settlePose(page)
    expect(await feetOffset(page)).toBe(0)
    await expect(visit).toHaveAttribute('data-active', 'false')
    await visit.getByRole('button', { name: /Continuar recorrido/ }).click()
    await visit.getByRole('button', { name: 'Saltar', exact: true }).click()
    await expect.poll(() => feetOffset(page)).toBeGreaterThan(.05)
    await expect.poll(() => feetOffset(page), { timeout: process.env.CI ? 60_000 : 15_000 }).toBe(0)
    expect(server.mutations).toEqual([])
    expect(errors).toEqual([])
  })

  test('the entry click acquires native pointer lock when the browser document supports it', async ({ page }) => {
    const rendered = expect.configure({ timeout: process.env.CI ? 15_000 : 5_000 })
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockProject(page, 'owner', true)
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    const canvas = visit.locator('canvas')
    await expect(canvas).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    // Some headless Chromium hosts expose the API but reject every document
    // with WrongDocumentError. Prove that on an ordinary visible DIV first;
    // an application-only failure must still fail this test.
    await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.id = 'walk-native-lock-probe'
      probe.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;background:white;padding:8px'
      probe.dataset.result = 'pending'
      const button = document.createElement('button')
      button.textContent = 'Verify native mouse capture'
      button.onclick = () => {
        try {
          void probe.requestPointerLock().then(() => { probe.dataset.result = 'locked' }, error => {
            probe.dataset.result = error.name
            probe.dataset.message = error.message
          })
        } catch (error) { probe.dataset.result = String(error) }
      }
      probe.append(button)
      document.body.append(probe)
    })
    await page.getByRole('button', { name: 'Verify native mouse capture', exact: true }).click()
    const probe = page.locator('#walk-native-lock-probe')
    await expect(probe).not.toHaveAttribute('data-result', 'pending')
    const capability = await probe.getAttribute('data-result')
    const capabilityMessage = await probe.getAttribute('data-message')
    test.skip(capability === 'WrongDocumentError', `Native pointer lock is unavailable for this browser document: a visible ordinary DIV also failed with ${capability}: ${capabilityMessage}`)
    expect(capability).toBe('locked')
    await expect.poll(() => probe.evaluate(element => document.pointerLockElement === element)).toBe(true)
    await page.evaluate(() => document.exitPointerLock())
    await expect.poll(() => page.evaluate(() => document.pointerLockElement === null)).toBe(true)
    await probe.evaluate(element => element.remove())
    await visit.getByRole('button', { name: /Entrar al departamento/ }).click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    await expect.poll(() => canvas.evaluate(element => document.pointerLockElement === element)).toBe(true)
    await settlePose(page)
    const initial = await mapPose(page)
    const initialPitch = await cameraPitch(page)
    // Headless Chromium pairs CDP absolute mouse moves with opposite recenter
    // deltas under native lock, also reproduced on a plain DIV without WebGL.
    // Keep real lock acquisition/release, then inject a known relative event to
    // verify the captured-input handler; this is not physical mouse automation.
    await canvas.evaluate(element => element.dispatchEvent(new MouseEvent('mousemove', {
      movementX: 120, movementY: 30, bubbles: true,
    })))
    await rendered.poll(async () => Math.abs((await mapPose(page)).degrees - initial.degrees)).toBeGreaterThan(5)
    await rendered.poll(async () => initialPitch - await cameraPitch(page)).toBeGreaterThan(.05)
    expect(await canvas.evaluate(element => document.pointerLockElement === element)).toBe(true)
    await visit.getByRole('button', { name: 'Preparar el paseo', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(visit.getByRole('dialog', { name: 'Preparar el paseo', exact: true })).toBeVisible()
    await expect(visit).toHaveAttribute('data-active', 'false')
    await expect.poll(() => page.evaluate(() => document.pointerLockElement === null)).toBe(true)
  })

  test('the furnished public reference renders at desktop and mobile widths', async ({ page }, testInfo) => {
    // Keep the full furnished site in this integration check. Software rendering
    // needs time for initial shaders and both desktop/mobile readbacks on CI.
    test.setTimeout(process.env.CI ? 480_000 : 90_000)
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied for fallback coverage', 'NotAllowedError'))
    })
    await page.goto('/#walkthrough')
    const rejectAnalytics = page.getByRole('button', { name: 'Rechazar analytics', exact: true })
    if (await rejectAnalytics.isVisible()) await rejectAnalytics.click()
    const visit = page.getByTestId('walkthrough')
    await expect(visit.locator('canvas')).toBeVisible({ timeout: 30_000 })
    await openWalkSettings(page)
    await visit.getByRole('combobox', { name: 'Punto de inicio', exact: true }).selectOption('living')
    await closeWalkSettings(page)
    await page.waitForLoadState('networkidle')
    await visit.getByRole('button', { name: /Entrar al departamento/ }).click()
    await expect(visit).toHaveAttribute('data-active', 'true')
    await expect(page.locator('.walk-map > g')).toHaveCount(1, { timeout: 30_000 })
    const lamp = visit.getByRole('button', { name: 'Luz del living', exact: true })
    await expect(lamp).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('l')
    await expect(lamp).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const desktop = '/tmp/t3-walkthrough-preview.png'
    await visit.screenshot({ path: desktop })
    await testInfo.attach('public-living-room', { path: desktop, contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(visit).toHaveAttribute('data-active', 'false')
    await expect(visit.getByRole('button', { name: /Continuar recorrido/ })).toBeVisible()
    await lamp.click()
    await expect(lamp).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const mobile = '/tmp/t3-walkthrough-mobile.png'
    await visit.screenshot({ path: mobile })
    await testInfo.attach('public-mobile', { path: mobile, contentType: 'image/png' })
    expect(errors).toEqual([])
  })
})

test.describe('guided walkthrough', { tag: '@webgl' }, () => {
  test.setTimeout(process.env.CI ? 300_000 : 120_000)
  const rendered = expect.configure({ timeout: process.env.CI ? 90_000 : 30_000 })

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Use free input', 'NotAllowedError'))
    })
  })

  test('room navigation respects closed doors, hands control back to the keyboard and resumes through M', async ({ page }) => {
    const server = await mockProject(page, 'owner', true, interactiveDoorScene())
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    const picker = visit.getByRole('dialog', { name: 'Ambientes' })
    const go = picker.getByRole('button', { name: 'Caminar hasta ahí' })
    const guide = visit.getByTestId('walk-guidance')
    await rendered(visit.locator('.walk-map > g')).toHaveCount(1)
    const origin = await mapPose(page)
    await visit.getByRole('button', { name: 'Ambientes', exact: true }).click()
    await picker.getByRole('button', { name: /Después de la puerta/ }).click()
    await go.click()
    await expect(picker.getByRole('status')).toContainText('No encontré un paso libre')
    await expect(visit).toHaveAttribute('data-active', 'false')
    expect((await mapPose(page)).transform).toBe(origin.transform)

    await picker.getByRole('button', { name: /Antes de la puerta/ }).click()
    await go.click()
    await expect(guide).toContainText('Antes de la puerta')
    await rendered.poll(async () => (await mapPose(page)).x).toBeGreaterThan(origin.x + .1)
    await page.keyboard.press('ArrowLeft')
    await expect(guide).toHaveCount(0)
    await expect(visit).toHaveAttribute('data-active', 'true')
    await settlePose(page)
    const interrupted = await mapPose(page)
    expect(interrupted.x).toBeLessThan(2)
    await page.keyboard.press('m')
    await expect(picker).toBeVisible()
    await expect(visit).toHaveAttribute('data-active', 'false')
    await go.click()
    await rendered(visit.getByRole('status').filter({ hasText: 'Llegaste' })).toBeVisible()
    await expect(guide).toHaveCount(0)
    const end = await mapPose(page)
    expect(end.x).toBeCloseTo(2, 2)
    expect(end.z).toBeCloseTo(2, 2)
    await expect(visit.locator('.walk-map [data-door-id="door-test-panel"]')).toHaveAttribute('data-openness', '0')
    expect(server.mutations).toEqual([])
  })

  test.describe('touch input', () => {
    test.use({ hasTouch: true })

    test('a touch on the visible floor guides the visitor to that point without crossing the partition', async ({ page }) => {
      const server = await mockProject(page, 'viewer', true, interactiveDoorScene())
      await page.goto(`${projectPath}#walkthrough`)
      const visit = page.getByTestId('walkthrough')
      await rendered(visit.locator('.walk-map > g')).toHaveCount(1)
      const origin = await mapPose(page)
      await visit.getByRole('button', { name: 'Entrar al departamento' }).click()
      const canvas = visit.locator('canvas')
      const bounds = (await canvas.boundingBox())!
      await canvas.tap({ position: { x: bounds.width / 2, y: bounds.height * .9 } })
      await expect(visit.getByTestId('walk-guidance')).toContainText('En camino')
      await rendered(visit.getByRole('status').filter({ hasText: 'Llegaste' })).toBeVisible()
      const end = await mapPose(page)
      expect(end.x).toBeGreaterThan(origin.x + 2)
      expect(end.x).toBeLessThan(3.75)
      expect(end.z).toBeCloseTo(origin.z, 2)
      expect(server.mutations).toEqual([])
    })
  })

  test('returning from an unsaved editor change rebuilds the scene at the previous viewpoint', async ({ page }) => {
    const server = await mockProject(page)
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    await rendered(visit.locator('.walk-map > g')).toHaveCount(1)
    await rendered(visit.locator('canvas')).toHaveAccessibleName('Recorrido en primera persona')
    const fixture = visit.locator('.walk-map [data-fixture-id="k-fridge"]')
    const before = Number(await fixture.getAttribute('x'))
    const start = await mapPose(page)
    await visit.getByRole('button', { name: 'Entrar al departamento' }).click()
    await page.keyboard.down('ArrowLeft')
    await rendered.poll(async () => (await mapPose(page)).degrees).not.toBe(start.degrees)
    await page.keyboard.press('Escape')
    await page.keyboard.up('ArrowLeft')
    await settlePose(page)
    const paused = await mapPose(page)
    await visit.getByRole('button', { name: 'Volver al diseño' }).click()
    await inspectItem(page, 'k-fridge')
    const x = page.getByLabel('X (m)', { exact: true })
    await x.fill('3.2')
    await x.blur()
    await action(page, 'Recorrer').click()
    await rendered(visit.locator('.walk-map > g')).toHaveCount(1)
    expect(Number(await fixture.getAttribute('x'))).toBeCloseTo(before + 1.2)
    expect((await mapPose(page)).transform).toBe(paused.transform)
    expect(server.saved.scene.fixtures[0].position[0]).toBe(2)
    expect(server.mutations).toEqual([])
  })

  test('previewing a viewer layout updates furniture in place without moving the visitor or saving', async ({ page }) => {
    const server = await mockProject(page, 'viewer')
    await page.goto(`${projectPath}#walkthrough`)
    const visit = page.getByTestId('walkthrough')
    await rendered(visit.locator('.walk-map > g')).toHaveCount(1)
    const fixture = visit.locator('.walk-map [data-fixture-id="k-fridge"]')
    const before = Number(await fixture.getAttribute('x'))
    const origin = await mapPose(page)
    await visit.getByRole('button', { name: 'Entrar al departamento' }).click()
    await page.keyboard.down('w')
    await rendered.poll(async () => {
      const current = await mapPose(page)
      return Math.hypot(current.x - origin.x, current.z - origin.z)
    }).toBeGreaterThan(.2)
    await page.keyboard.press('Escape')
    await page.keyboard.up('w')
    await expect(visit).toHaveAttribute('data-active', 'false')
    await settlePose(page)
    const paused = await mapPose(page)
    const panel = await openWalkSettings(page)
    const layout = panel.getByRole('combobox', { name: 'Distribuciones', exact: true })
    await layout.selectOption('layout-alternate')
    await expect(layout).toHaveValue('layout-alternate')
    await expect(visit.getByRole('status').filter({ hasText: 'Diseño actualizado' })).toBeVisible()
    await rendered.poll(async () => Number(await fixture.getAttribute('x'))).toBeCloseTo(before + 1)
    await settlePose(page)
    expect((await mapPose(page)).transform).toBe(paused.transform)
    await closeWalkSettings(page)
    await visit.getByRole('button', { name: 'Volver al diseño' }).click()
    expect(await currentLayout(page)).toBe('layout-original')
    expect(server.saved.scene.fixtures[0].position[0]).toBe(2)
    expect(server.mutations).toEqual([])
  })
})

test('public walkthrough follows another tab’s layout and relocates only when blocked', { tag: '@webgl' }, async ({ page, context }) => {
  test.setTimeout(process.env.CI ? 300_000 : 120_000)
  const { DEMO_LAYOUT_KEY, encodeDemoLayout, moveDemoFixture, originalDemoFixtures, toggleDemoFixture } = await import('../../../apps/web/src/lib/demo-layout')
  const writer = await context.newPage()
  await writer.route('**/layout-writer', route => route.fulfill({ contentType: 'text/plain', body: 'Layout writer' }))
  await writer.goto('/layout-writer')
  const publish = (fixtures: ProjectSnapshot['fixtures']) => writer.evaluate(({ key, value }) =>
    localStorage.setItem(key, value), { key: DEMO_LAYOUT_KEY, value: encodeDemoLayout(fixtures)! })
  await page.bringToFront()
  await usePrivateInteractionCanvas(page)
  await page.goto('/#walkthrough')
  const visit = page.getByTestId('walkthrough')
  const table = visit.locator('.walk-map [data-fixture-id="living-table"]')
  await expect(visit.locator('.walk-map > g')).toHaveCount(1, { timeout: 60_000 })
  await expect(table).toHaveCount(1)
  const original = originalDemoFixtures()
  const observer = await mapPose(page)
  await publish(toggleDemoFixture(original, 'living-table', false))
  await expect(table).toHaveCount(0)
  await settlePose(page)
  expect((await mapPose(page)).transform).toBe(observer.transform)

  const height = original.find(item => item.id === 'living-table')!.position[1]
  // The minimap uses the enlarged public preview. The writer persists reference
  // coordinates, just like a drag in the public apartment viewer.
  const position = referencePosition('living-table', [observer.x, height, observer.z])
  const fixtures = moveDemoFixture(original, 'living-table', { position })
  const preview = previewScene(bundled, fixtures)
  const tablePosition = preview.fixtures.find(item => item.id === 'living-table')!.position
  expect(tablePosition[0]).toBeCloseTo(observer.x, 6)
  expect(tablePosition[2]).toBeCloseTo(observer.z, 6)
  const updated = buildWalkWorld(preview)
  expect(isWalkPositionFree(updated, [observer.x, observer.z])).toBe(false)
  await publish(fixtures)
  await expect(table).toHaveCount(1)
  await expect(visit.getByRole('status').filter({ hasText: 'Tu posición quedó bloqueada' })).toBeVisible()
  await expect.poll(async () => {
    const { x, z } = await mapPose(page)
    return isWalkPositionFree(updated, [x, z])
  }, { timeout: 30_000 }).toBe(true)
})
