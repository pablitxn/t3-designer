import assert from 'node:assert/strict'
import test from 'node:test'
import { monsteraUrl } from '@t3-designer/asset-schema'
import { ProjectSnapshotSchema } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { addFixture, fixtureInspection, getActiveLayout, tryModelInCopy, updateFixture } from '../../../apps/web/src/editor/model.ts'
import { dimensionsFromCentimetres } from '../../../apps/web/src/lib/asset-api.ts'
import { isMonsteraRug, rugDefaults } from '../../../apps/web/src/lib/monstera-rug.ts'
import { buildWalkWorld } from '../../../apps/web/src/walkthrough/navigation.ts'

test('the workshop accepts 1.5 cm only for the full green Monstera size', () => {
  const cm = ['120', '1.5', '160']
  assert.deepEqual(dimensionsFromCentimetres(cm, monsteraUrl), [1.2, .015, 1.6])
  const inches = cm.map(size => String(Number((Number(size) / 2.54).toFixed(6)) * 2.54))
  assert.deepEqual(dimensionsFromCentimetres(inches, monsteraUrl), [1.2, .015, 1.6])
  assert.throws(() => dimensionsFromCentimetres(cm))
  assert.throws(() => dimensionsFromCentimetres(['120', '1.5', '180'], monsteraUrl))
  assert.throws(() => dimensionsFromCentimetres(['120', '0', '160'], monsteraUrl))
})

test('a project rug follows the floor and remains walkable after a rename, move and reload', () => {
  const source = { url: monsteraUrl + '&cmpid=test', description: 'Photo reference', dimensionalStatus: 'manufacturer-specified' as const }
  const defaults = rugDefaults({ kind: 'rug', source })!
  assert.ok(defaults.evidence.includes(monsteraUrl) && !defaults.evidence.includes('cmpid'))
  assert.equal(rugDefaults({ kind: 'procedural', source }), undefined)
  const scene = buildProjectSnapshot()
  const id = '31c56080-e75d-4c3f-a6e6-6120be5af677'
  scene.project.id = 'b8a4c029-62de-492f-af5e-5838efcb7dba'
  scene.assets.push({ ...defaults, id, label: 'Monstera Leaf', dimensions: [1.2, .015, 1.6], mobility: 'movable',
    dimensionalStatus: 'estimated', repoPath: `private/${id}/model.glb`, url: `/api/projects/${scene.project.id}/assets/${id}/files/model.glb` })
  const withRug = addFixture(scene, id, 'leaf', 'living')
  const rug = withRug.fixtures.find(f => f.id === 'leaf')!
  const [x, y, z] = rug.position
  assert.equal(y, scene.geometry.floor.elevation + .006)
  const edited = updateFixture(withRug, 'leaf', { label: 'Green', position: [x-.1, y, z], rotation: .25 })
  const reloaded = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(edited)))
  const hash = `#inspect?layout=${getActiveLayout(edited).id}&asset=${id}`
  assert.equal(fixtureInspection(reloaded, hash)?.fixtureId, 'leaf')
  const base = buildWalkWorld(scene).blockers
  assert.deepEqual(buildWalkWorld(reloaded).blockers, base)
  const asset = reloaded.assets.find(a => a.id === id)!
  assert.ok(isMonsteraRug(asset))
  assert.equal(isMonsteraRug(asset, { dimensions: [1.2, .1, 1.6] }), false)
  assert.equal(isMonsteraRug({ ...asset, url: '/demo-assets/elsystem-v1/model.glb' }), false)
  const locked = structuredClone(reloaded)
  locked.fixtures.find(f => f.id === 'leaf')!.mobility = 'fixed'
  assert.equal(buildWalkWorld(locked).blockers.length, base.length+1)
  const lifted = updateFixture(reloaded, 'leaf', { position: [x, .012, z] })
  assert.equal(buildWalkWorld(lifted).blockers.length, base.length+1)
  const raised = updateFixture(reloaded, 'leaf', { position: [x, .4, z] })
  assert.equal(buildWalkWorld(raised).blockers.length, base.length+1)
  asset.evidence = 'Imported from your library'
  assert.equal(buildWalkWorld(reloaded).blockers.length, base.length+1)

  const table = addFixture(scene, 'low-table', 'stand', 'living', [x, .1, z])
  const copy = tryModelInCopy(table, 'green', 'Leaf trial', id, { replaceId: 'stand' })
  assert.equal(copy.fixtures.find(f => f.id === 'stand')!.position[1], y)
  assert.equal(table.fixtures.find(f => f.id === 'stand')!.position[1], .1)
})
