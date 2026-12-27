import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshStandardMaterial } from 'three'
import { oraneUrl } from '@t3-designer/asset-schema'
import { ProjectSnapshotSchema, fixtureLightPosition, type Fixture } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { activeFixtureLightIds, enabledFixtureLight, kelvinColor } from '../../../apps/web/src/lib/design-lighting.ts'
import { fixtureScale } from '../../../apps/web/src/lib/fixture-sizing.ts'
import { fitPendant } from '../../../apps/web/src/lib/orane-model.ts'
import { pendantDefaults, pendantDrop, pendantSteps } from '../../../apps/web/src/lib/pendant-light.ts'
import { inspectPlacement } from '../../../apps/web/src/editor/wall-mirror.ts'
import { addFixture, duplicateLayout, fixtureSurfaceAt, selectLayout, setFixtureLight, tryModelInCopy, updateFixture } from '../../../apps/web/src/editor/model.ts'
import { buildWalkWorld } from '../../../apps/web/src/walkthrough/navigation.ts'

const id = 'pendant-test'
const assetId = 'c301af76-1193-44c8-be25-473d97136742'
const source = { url: oraneUrl + '?utm_source=shopping', description: 'Orane', dimensionalStatus: 'estimated' as const }
const defaults = pendantDefaults({ kind: 'pendant-light', source })!
const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8, `Expected ${y}, got ${x}`)

function project() {
  const scene = buildProjectSnapshot()
  scene.project.id = 'c301af76-1193-44c8-be25-473d97136741'
  scene.assets.push({
    id: assetId, dimensions: [.78, .85, .78], label: 'Orane',
    repoPath: `private/${assetId}/model.glb`, url: `/api/projects/${scene.project.id}/assets/${assetId}/files/model.glb`,
    ...defaults, dimensionalStatus: 'estimated', mobility: 'movable',
  })
  return scene
}

test('only the referenced private pendant gets an integrated emitter and a variable cord', () => {
  const asset = project().assets.at(-1)!
  assert.equal(pendantDefaults({ kind: 'procedural', source }), undefined)
  assert.equal(pendantDefaults({ kind: 'pendant-light', source: { ...source, url: oraneUrl + '0' } }), undefined)
  assert.ok(asset.evidence.endsWith(oraneUrl))
  assert.equal(pendantDrop(asset), .85)
  assert.equal(pendantDrop({ ...asset, url: '/models/current/lamp.glb' }), undefined)
  assert.equal(pendantDrop({ ...asset, evidence: 'Orane' }), undefined)
  assert.equal(pendantDrop(asset, { dimensions: [.5, .8, .45] }), undefined)
  assert.equal(pendantDrop(asset, { dimensions: [.78, 1.2, .78] }), undefined)
})

test('switching a dark lamp back on restores its own brightness without mutating the design', () => {
  const preset = defaults.light
  const zero = { ...preset, lumens: 0, kelvin: 4000 }
  assert.deepEqual(enabledFixtureLight(zero, preset), { ...zero, lumens: 14 })
  assert.equal(zero.lumens, 0)
  assert.equal(enabledFixtureLight({ ...zero, enabled: false, lumens: 17 }, preset).lumens, 17)
  assert.equal(enabledFixtureLight(preset, preset), preset)
})

test('the height buttons stop at each end of the cord even after a manual edit', () => {
  assert.deepEqual(pendantSteps(.85), { shorter: .05, longer: .05 })
  assert.equal(pendantSteps(.3).shorter, 0)
  assert.equal(pendantSteps(1).longer, 0)
  close(pendantSteps(.312).shorter, .012)
  close(pendantSteps(.995).longer, .005)
})

test('the ceiling anchor, filament origin, saved bounds and inspection link follow just the edited layout', () => {
  const original = addFixture(project(), assetId, id, 'living')
  const originalFixture = original.fixtures.at(-1)!
  const [x, y, z] = originalFixture.position
  const { ceiling } = fixtureSurfaceAt(original, [x, z])
  close(y + .85, ceiling)
  const trial = duplicateLayout(original, 'trial', 'Trial')
  const changed = updateFixture(trial, id, { position: [x, ceiling - .3, z], rotation: 1.5, label: 'Dining lamp' })
  const saved = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(changed)))
  const f = saved.fixtures.at(-1)!, asset = saved.assets.at(-1)!
  assert.equal(inspectPlacement(saved, '#inspect?layout=trial&asset=' + assetId)?.fixtureId, id)
  assert.deepEqual(f.dimensions, [.78, .3, .78])
  assert.deepEqual(fixtureScale(f, asset), [1, 1, 1])
  close(fixtureLightPosition(f)![1], ceiling - .3 + .0475)
  assert.ok(activeFixtureLightIds(saved).has(id))
  assert.ok(!activeFixtureLightIds(setFixtureLight(saved, id, { ...f.light!, enabled: false })).has(id))
  const blocker = buildWalkWorld(saved).staticBlockers.find(b => b.bottom === f.position[1] && b.center[0] === x)!
  close(blocker.top, ceiling)
  assert.deepEqual(selectLayout(saved, 'layout-original').fixtures.at(-1), originalFixture)
  assert.equal(updateFixture(saved, id, { position: [x, y, z] }).fixtures.at(-1)?.dimensions, undefined)
  assert.throws(() => updateFixture(saved, id, { position: [x, ceiling - 1.01, z] }), /cord length/)
  assert.throws(() => addFixture(saved, assetId, 'second', 'living', [x, ceiling - .29, z]), /cord length/)
  const explicit = addFixture(saved, assetId, 'second', 'living', [x, ceiling - 1, z])
  assert.deepEqual(explicit.fixtures.at(-1)?.dimensions, [.78, 1, .78])
})

test('a movable replacement hangs from the ceiling and global scaling still fits ordinary slots', () => {
  const scene = addFixture(project(), 'low-table', 'target', 'living')
  const trial = tryModelInCopy(scene, 'trial', 'Trial', assetId, { replaceId: 'target' })
  const f = trial.fixtures.at(-1)!, asset = trial.assets.at(-1)!
  close(f.position[1] + .85, fixtureSurfaceAt(scene, [f.position[0], f.position[2]]).ceiling)
  assert.equal(f.light?.enabled, true)
  const slot: Fixture = { ...f, dimensions: [.39, 1.7, .39] }
  assert.deepEqual(fixtureScale(slot, asset), [.5, 2, .5])
  assert.equal(scene.fixtures.at(-1)?.assetId, 'low-table')
})

test('two instances share geometry while adjusting only the lead, rose and bulb materials', () => {
  const template = new Group()
  template.userData.t3Pendant = 'orane-78'
  for (const name of ['OraneCord', 'OraneRose', 'OraneShade', 'OraneGlass', 'OraneFilaments', 'OraneWires']) {
    const node = new Mesh(undefined, new MeshStandardMaterial())
    node.name = name
    node.castShadow = node.receiveShadow = true
    template.add(node)
  }
  const model = template.clone(), other = template.clone()
  const part = (name: string, instance = model) => instance.getObjectByName('Orane' + name) as Mesh<never, MeshStandardMaterial>
  const reset = fitPendant(model, .85, 1, defaults.light)!
  const off = fitPendant(other, .85, .3, { ...defaults.light, lumens: 0 })!
  for (const [instance, height] of [[model, 1], [other, .3]] as const) {
    const lead = part('Cord', instance)
    close(lead.position.y + .195 * lead.scale.y, .195)
    close(lead.position.y + (.85 - .051) * lead.scale.y, height - .051)
    close(part('Rose', instance).position.y + .85, height)
    assert.equal(part('Shade', instance).material, part('Shade', template).material)
    assert.equal(part('Shade', instance).scale.y, 1)
    assert.equal(part('Glass', instance).castShadow, false)
    assert.equal(part('Glass', instance).material.depthWrite, false)
    assert.notEqual(part('Glass', instance).material.onBeforeCompile, part('Glass', template).material.onBeforeCompile)
    assert.equal(part('Filaments', instance).geometry, part('Filaments', template).geometry)
  }
  assert.equal(part('Filaments', other).material.emissiveIntensity, 0)
  assert.ok(part('Filaments').material.emissiveIntensity > 0)
  assert.equal('#' + part('Filaments').material.emissive.getHexString(), kelvinColor(2700))
  assert.equal(part('Glass', template).castShadow, true)
  assert.equal(part('Glass', template).material.depthWrite, true)
  reset()
  off()
  assert.equal(part('Cord').scale.y, 1)
  assert.equal(part('Glass').material, part('Glass', template).material)
  assert.equal(part('Glass').castShadow, true)
})
