import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { ProjectSnapshotSchema } from '@t3-designer/scene-schema'
import type { Asset } from '@t3-designer/asset-schema'
import { softwareWebGLArgs } from '../../../apps/web/playwright-webgl'
import { creditFixture } from './credit-fixture'

test.use({
  locale: 'es-AR', viewport: { width: 390, height: 844 },
  launchOptions: {
    channel: process.env.T3_PLAYWRIGHT_CHANNEL,
    executablePath: process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH,
    args: softwareWebGLArgs,
  },
})

test('an Assets visit previews a saved revision and a temporary room without writing the project', { tag: '@webgl' }, async ({ page }) => {
  test.setTimeout(90_000)
  const scene = ProjectSnapshotSchema.parse(JSON.parse(readFileSync(new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8')))
  const id = '1f1aae27-74fe-46ac-92b8-3df117cbcf06'
  scene.project = { id, name: 'Test apartment' }
  scene.fixtures = scene.fixtures.filter(item => item.id === 'living-table')
  const table = scene.assets.find(item => item.id === 'low-table')!
  const asset: Asset = {
    id: 'table-revision', jobId: 'table-job', kind: 'procedural', label: table.label, dimensions: table.dimensions,
    createdAt: '2026-10-04T12:00:00Z', source: { description: table.label, dimensionalStatus: 'estimated' },
    fidelityStatus: 'draft', warnings: [], files: {
      model: '/api/assets/table-revision/files/model.glb', preview: '/t3-mark.svg', blend: '#blend', manifest: '#manifest', request: '#request',
    },
  }
  const writes: string[] = []
  const summary = { id, name: scene.project.name, stage: 'ready', role: 'viewer' }
  await page.route('**/api/**', route => {
    const req = route.request()
    const { pathname, search } = new URL(req.url())
    if (req.method() !== 'GET') writes.push(req.method() + ' ' + pathname)
    if (pathname === '/api/me') return route.fulfill({ json: { user: { id: 'visitor', name: 'Visitor', email: 'visitor@example.test', role: 'user' } } })
    if (pathname === '/api/credits') return route.fulfill({ json: creditFixture })
    if (pathname === '/api/jobs') return route.fulfill({ json: { jobs: [] } })
    if (pathname === '/api/health') return route.fulfill({ json: { status: 'ok', generationEnabled: false, codex: {}, blender: {} } })
    if (pathname === '/api/assets') return route.fulfill({ json: { assets: [asset] } })
    if (pathname === asset.files.model) return route.fulfill({
      contentType: 'model/gltf-binary', body: readFileSync(new URL('../../../apps/web/public/models/current/low-table.glb', import.meta.url)),
    })
    if (pathname === '/api/projects') return route.fulfill({ json: { projects: [summary] } })
    if (pathname === `/api/projects/${id}`) return route.fulfill({ json: { project: { ...summary, scene } } })
    if (pathname === `/api/projects/${id}/assets` && search === '?library=matches') {
      return route.fulfill({ json: { matches: [{ id: table.id, libraryId: asset.id }] } })
    }
    return route.fulfill({ status: 404 })
  })
  await page.goto('/app/assets?assetId=' + asset.id)
  await page.getByRole('button', { name: 'Comparar en 3D' }).click()
  const visit = page.getByRole('dialog', { name: table.label })
  const position = visit.getByRole('combobox', { name: 'Ubicación en el diseño' })
  await expect(visit.locator('.visit-canvas canvas')).toBeVisible({ timeout: 30_000 })
  await expect(position).toHaveValue('fixture:living-table')
  await visit.getByRole('button', { name: 'Sin el objeto' }).click()
  await expect(visit.getByRole('button', { name: 'Con el objeto' })).toBeVisible()
  await position.selectOption('room:living')
  await expect(visit).toContainText('Prueba a escala real')
  await visit.getByRole('button', { name: 'Ver original' }).click()
  await expect(visit).toContainText('Diseño original')
  await visit.getByRole('button', { name: 'Explorar en 3D' }).click()
  await visit.getByRole('button', { name: 'Mi diseño 3D' }).click()
  await expect(position).toHaveValue('room:living')
  await page.keyboard.press('Escape')
  await expect(visit).toHaveCount(0)
  expect(writes).toEqual([])
})
