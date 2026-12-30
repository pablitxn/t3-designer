import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { ProjectSnapshotSchema } from '@t3-designer/scene-schema'
import { floorPoint, matchesSize, metricModel, placeAt } from '../../../apps/web/src/components/asset-visit/metric.ts'
import { matchingLayout, movableTargets, visitLocation } from '../../../apps/web/src/components/asset-visit/visit-location.ts'
import { duplicateLayout, getActiveLayout, removeFixture } from '../../../apps/web/src/editor/model.ts'

const dimensions = [2, .72, 1]
function sofa() {
  const mesh = new Mesh(new BoxGeometry(...dimensions))
  mesh.position.set(.03, .36, -.05)
  return new Group().add(mesh)
}

test('the metric model preserves metres, centres its base and leaves the GLTF cache untouched', () => {
  const source = sofa()
  const model = metricModel(source, dimensions, [0, Math.PI / 2, 0])
  assert.ok(model)
  const bounds = new Box3().setFromObject(model, true)
  assert.ok(matchesSize(bounds.getSize(new Vector3()).toArray(), [1, .72, 2]))
  assert.ok(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, .36, 0)) < 1e-6)
  assert.ok(Math.abs(bounds.min.y) < 1e-6)
  assert.deepEqual(model.scale.toArray(), [1, 1, 1])
  assert.equal(source.children[0].castShadow, false)
  assert.deepEqual(source.children[0].position.toArray(), [.03, .36, -.05])
  assert.equal(source.parent, null)
  const tilted = metricModel(source, dimensions, [0, 0, Math.PI / 2])
  assert.ok(tilted)
  const tiltedBounds = new Box3().setFromObject(tilted, true)
  assert.ok(Math.abs(tiltedBounds.min.y) < 1e-6)
  assert.ok(matchesSize(tiltedBounds.getSize(new Vector3()).toArray(), [.72, 2, 1]))
})

test('the viewer rejects unverified scale, invalid orientation and unsupported placement geometry', () => {
  const source = sofa()
  assert.ok(matchesSize([2.0009, .7201, .99999], dimensions))
  for (const bad of [[2.0011, .72, 1], [200, 72, 100], [2, NaN, 1], [2, .72], [2, 0, 1]]) {
    assert.equal(metricModel(source, bad, [0, 0, 0]), null)
  }
  assert.equal(metricModel(source, dimensions, [0, Infinity, 0]), null)
  source.children[0].position.y += .02
  assert.equal(metricModel(source, dimensions, [0, 0, 0]), null)
  const instances = new InstancedMesh(new BoxGeometry(...dimensions), new MeshStandardMaterial(), 1)
  instances.setMatrixAt(0, new Matrix4().makeTranslation(0, .36, 0))
  assert.equal(metricModel(instances, dimensions, [0, 0, 0]), null)
})

test('AR accepts horizontal hits below the viewer and rejects walls, ceilings, distant or missing poses', () => {
  const eye = new Vector3(0, 1.6, 2.4)
  const point = new Vector3()
  const matrix = new Matrix4().makeTranslation(.5, .02, -.1)
  assert.ok(floorPoint(matrix.elements, eye, point))
  for (const bad of [
    new Matrix4().makeRotationX(Math.PI / 2), new Matrix4().makeTranslation(1, 2.3, 0),
    new Matrix4().makeTranslation(0, 1.3, 2.4), new Matrix4().makeTranslation(20, 0, 0),
    new Matrix4().makeTranslation(NaN, 0, 0),
  ]) assert.equal(floorPoint(bad.elements, eye, point), false)
  assert.equal(floorPoint([], eye, point), false)
  assert.deepEqual(point.toArray(), [.5, .02, -.1])
  const anchor = new Group()
  anchor.scale.setScalar(100)
  placeAt(anchor, point, eye, Math.PI / 12)
  assert.deepEqual(anchor.position.toArray(), point.toArray())
  assert.equal(anchor.rotation.y, Math.atan2(-.5, 2.5) + Math.PI / 12)
  assert.deepEqual(anchor.scale.toArray(), [1, 1, 1])
})

const project = ProjectSnapshotSchema.parse(JSON.parse(readFileSync(new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8')))
test('the comparison finds a saved revision, preferring the current layout without switching the project', () => {
  const originalId = getActiveLayout(project).id
  const scene = duplicateLayout(project, 'trial', 'Trial')
  const fixture = movableTargets(scene).find(item => item.id === 'living-table')!
  assert.equal(matchingLayout(scene, fixture.assetId), 'trial')
  const without = removeFixture(scene, fixture.id)
  assert.equal(matchingLayout(without, fixture.assetId), originalId)
  assert.equal(matchingLayout(without, 'another-revision'), 'trial')
  assert.equal(matchingLayout(without), 'trial')
  assert.equal(getActiveLayout(without).id, 'trial')
})

test('a visit borrows a movable position at natural size and preserves the back edge on depth changes', () => {
  const before = structuredClone(project)
  const table = project.fixtures.find(item => item.id === 'living-table')!
  const oldDepth = (table.dimensions ?? project.assets.find(item => item.id === table.assetId)!.dimensions)[2]
  const at = visitLocation(project, 'fixture:living-table', oldDepth + 1, .72, true)
  assert.ok(at)
  assert.equal(at.position[2], table.position[2] + .5)
  assert.equal(at.rotation, table.rotation)
  assert.equal(at.replaceId, table.id)
  assert.deepEqual(visitLocation(project, 'fixture:living-table', oldDepth + 1, .72, false)?.position, table.position)
  assert.equal(visitLocation(project, 'fixture:k-sink', 1, .72, false), null)
  assert.equal(visitLocation(project, 'room:missing', 1, .72, false), null)
  assert.equal(visitLocation(project, 'room:living', 1, 20, false), null)
  assert.equal(visitLocation(project, 'room:living', 1, .72, false)?.replaceId, undefined)
  assert.equal(visitLocation(project, 'room:living', 1, .72, false)?.roomId, 'living')
  assert.deepEqual(project, before)
})
