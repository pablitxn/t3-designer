import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { couchieDimensions, couchieModes } from '@t3-designer/asset-schema'
import { ProjectSnapshotSchema, type Fixture, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { configureCouchie, couchieOptions } from '../../../apps/web/src/editor/couchie.ts'
import { duplicateLayout, ensureEditor, getActiveLayout, selectLayout } from '../../../apps/web/src/editor/model.ts'

const scene = ProjectSnapshotSchema.parse(JSON.parse(readFileSync(new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8')))
const models = couchieModes.map((mode): ProjectSnapshot['assets'][number] => ({
  id: 'sofa-' + mode, url: '/models/test/' + mode + '.glb', label: 'Couchie Wine · ' + mode,
  evidence: 'Test fixture', repoPath: 'tests/fixtures/' + mode + '.glb',
  dimensions: [...couchieDimensions[mode]], mobility: 'movable', dimensionalStatus: 'estimated',
}))
const sofa: Fixture = { ...scene.fixtures.find(row => row.id === 'k-fridge')!,
  assetId: 'sofa-sofa', label: 'Couchie Wine', position: [2, 0, 3], rotation: -Math.PI / 2 }
const sample = { ...scene, assets: [...scene.assets, ...models],
  fixtures: scene.fixtures.map(row => row.id === sofa.id ? sofa : row) }

test('a sofa opens into the room from its back edge and changes only the active layout', () => {
  const snapshot = ensureEditor(sample)
  const copy = duplicateLayout(snapshot, 'other', 'Another room arrangement')
  assert.deepEqual(couchieOptions(copy, sofa).map(option => option.mode), ['sofa', 'lounge', 'single', 'double'])
  const bed = configureCouchie(copy, sofa.id, 'sofa-double')
  const row = getActiveLayout(bed).fixtures.find(item => item.id === sofa.id)!
  assert.deepEqual(row.position, [1.5, 0, 3])
  assert.equal(row.assetId, 'sofa-double')
  assert.equal(row.rotation, sofa.rotation)
  assert.equal(configureCouchie(bed, sofa.id, 'sofa-double'), bed)
  assert.deepEqual(selectLayout(bed, getActiveLayout(snapshot).id).fixtures, snapshot.fixtures)
  const folded = configureCouchie(bed, sofa.id, 'sofa-sofa')
  assert.deepEqual(folded.fixtures.find(item => item.id === sofa.id)?.position, sofa.position)
  assert.deepEqual(folded.fixtures.filter(row => row.id !== sofa.id), sample.fixtures.filter(row => row.id !== sofa.id))
  assert.equal(getActiveLayout(copy).fixtures.find(item => item.id === sofa.id)?.assetId, 'sofa-sofa')
  ProjectSnapshotSchema.parse(folded)
})

test('the configurator respects fixed objects, missing models, resized furniture and unrelated products', () => {
  const fixed = { ...sofa, mobility: 'fixed' as const }
  assert.deepEqual(couchieOptions(sample, fixed), [])
  assert.deepEqual(couchieOptions(sample, { ...sofa, dimensions: [2.4, .72, 1] }), [])
  assert.deepEqual(couchieOptions({ ...sample, assets: scene.assets }, sofa), [])
  const other = { ...sample, assets: models.map(asset => ({ ...asset, label: 'Other product' })) }
  assert.deepEqual(couchieOptions(other, sofa), [])
  assert.throws(() => configureCouchie(sample, sofa.id, 'fridge-freezer'))
  assert.throws(() => configureCouchie({ ...sample, fixtures: [fixed] }, sofa.id, 'sofa-single'))
  const limited = { ...sample, assets: models.filter(asset => asset.id !== 'sofa-lounge') }
  assert.deepEqual(couchieOptions(limited, sofa).map(option => option.mode), ['sofa', 'single', 'double'])
})
