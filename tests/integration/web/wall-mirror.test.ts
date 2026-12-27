import assert from 'node:assert/strict'
import test from 'node:test'
import { polygonCentroid } from '@t3-designer/geometry'
import { laiaDimensions, laiaUrl } from '@t3-designer/asset-schema'
import { ProjectSnapshotSchema } from '@t3-designer/scene-schema'
import { addFixture, duplicateFixture, duplicateLayout, getActiveLayout, rotateFixture, selectLayout, updateFixture } from '../../../apps/web/src/editor/model.ts'
import { inspectPlacement, mirrorDefaults, mirrorMount, rehangMirror } from '../../../apps/web/src/editor/wall-mirror.ts'
import { buildWalkWorld } from '../../../apps/web/src/walkthrough/navigation.ts'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'

const vertical = 'ae280d8b-2082-49b6-8a45-a5649fda1146'
const horizontal = 'ae280d8b-2082-49b6-8a45-a5649fda1147'
const id = 'living-mirror'

test('importing either Laia mounting keeps only the canonical product URL', () => {
  const source = { description: 'Mirror', dimensionalStatus: 'manufacturer-specified' as const, url: laiaUrl + '&queryID=' + 'f'.repeat(32) }
  assert.deepEqual(mirrorDefaults({ kind: 'wall-mirror', source }), { evidence: `Atmosphera Laia · ${laiaUrl}` })
  assert.equal(mirrorDefaults({ kind: 'procedural', source }), undefined)
})

function mounted() {
  const scene = buildProjectSnapshot()
  scene.project.id = 'ae280d8b-2082-49b6-8a45-a5649fda1145'
  for (const [assetId, orientation] of [[vertical, 'vertical'], [horizontal, 'horizontal']] as const) {
    scene.assets.push({
      id: assetId, label: orientation, dimensions: [...laiaDimensions[orientation]],
      url: `/api/projects/${scene.project.id}/assets/${assetId}/files/model.glb`,
      repoPath: `private/${assetId}/model.glb`, evidence: `Laia · ${laiaUrl} · ${orientation}`,
      dimensionalStatus: 'estimated', mobility: 'movable',
    })
  }
  const [x, z] = polygonCentroid(scene.apartment.rooms.find(room => room.id === 'living')!.polygon)
  return rotateFixture(addFixture(scene, vertical, id, 'living', [x, .9, z]), id, Math.PI / 2)
}

test('rehanging Laia keeps the wall centre and yaw, with matching saved geometry and walking bounds', () => {
  const original = mounted()
  const before = original.fixtures.find(item => item.id === id)!
  const [x, , z] = before.position
  const trial = duplicateLayout(original, 'trial', 'Trial')
  const next = rehangMirror(trial, id)
  const saved = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(next)))
  const after = saved.fixtures.find(item => item.id === id)!
  assert.equal(after.assetId, vertical)
  assert.equal(after.roll, -Math.PI / 2)
  const originalLink = `#inspect?layout=trial&asset=${vertical}`
  assert.equal(inspectPlacement(saved, originalLink)?.fixtureId, id)
  assert.equal(inspectPlacement(duplicateFixture(saved, id, 'another'), originalLink), null)
  assert.equal(after.label, before.label)
  assert.equal(inspectPlacement(saved, `#inspect?layout=trial&asset=${horizontal}`)?.fixtureId, id)
  assert.equal(after.rotation, before.rotation)
  assert.deepEqual(after.position, [x, 1.18, z])
  assert.equal(after.dimensions, undefined)
  assert.equal(next.assets, original.assets)
  assert.deepEqual(selectLayout(saved, getActiveLayout(original).id).fixtures, original.fixtures)
  const panel = buildWalkWorld(saved).staticBlockers.find(box => box.center[0] === x && box.center[1] === z && box.bottom === 1.18)!
  assert.equal(panel.halfWidth, .57)
  assert.equal(panel.halfDepth, .025)
  assert.ok(Math.abs(panel.top - 1.76) < 1e-8)
  assert.equal(panel.sin, 1)
  assert.deepEqual(rehangMirror(saved, id).fixtures, original.fixtures)
  const renamed = updateFixture(saved, id, { label: 'My mirror' })
  assert.equal(rehangMirror(renamed, id).fixtures.find(item => item.id === id)!.label, 'My mirror')
})

test('one mirror can rotate independently of a second file, without guessing ambiguous historical links', () => {
  const scene = mounted()
  const fixture = scene.fixtures.find(item => item.id === id)!
  assert.equal(mirrorMount(scene, fixture)?.target, 'horizontal')
  assert.equal(mirrorMount(scene, { ...fixture, mobility: 'fixed' }), undefined)
  assert.equal(mirrorMount(scene, { ...fixture, dimensions: [.5, 1, .05] }), undefined)
  const target = scene.assets.find(asset => asset.id === horizontal)!
  const duplicate = { ...target, id: 'another' }
  const ambiguous = { ...scene, assets: [...scene.assets, duplicate] }
  const link = `#inspect?layout=${getActiveLayout(scene).id}&asset=${horizontal}`
  assert.equal(inspectPlacement(ambiguous, link), null)
  assert.equal(inspectPlacement(scene, link)?.fixtureId, id)
  scene.assets = scene.assets.filter(item => item !== target)
  const single = rehangMirror(scene, id).fixtures.find(item => item.id === id)!
  assert.equal(single.assetId, vertical)
  assert.equal(single.roll, -Math.PI / 2)
  scene.assets.find(asset => asset.id === vertical)!.evidence = laiaUrl + '-other'
  assert.throws(() => rehangMirror(scene, id), /No matching mirror/)
})

test('the new vertical envelope must stay between the local floor and ceiling', () => {
  const current = rehangMirror(mounted(), id)
  const [x, , z] = current.fixtures.find(item => item.id === id)!.position
  const low = updateFixture(current, id, { position: [x, .1, z] })
  assert.throws(() => rehangMirror(low, id), /below the local floor/)
  const high = updateFixture(current, id, { position: [x, current.geometry.ceiling.elevation - .7, z] })
  assert.throws(() => rehangMirror(high, id), /above the ceiling/)
})
