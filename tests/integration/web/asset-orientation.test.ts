import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Euler, Group, Vector3 } from 'three'
import { fixtureDimensions, fixtureLightPosition, orientedDimensions, ProjectSnapshotSchema, type Fixture, type Orientation } from '@t3-designer/scene-schema'
import { addFixture, duplicateFixture, duplicateLayout, getActiveLayout, orientFixture, rotateFixture, selectLayout, updateFixture } from '../../../apps/web/src/editor/model.ts'
import { fixtureBounds, fixturePose } from '../../../apps/web/src/lib/fixture-sizing.ts'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'

const quarter = Math.PI / 2
const natural: [number, number, number] = [.58, 1.14, .05]
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`)

test('presets keep exact dimensions and custom angles follow the same YXZ transform as Three', () => {
  assert.deepEqual(orientedDimensions(natural, [0, 0, -quarter]), [1.14, .58, .05])
  assert.deepEqual(orientedDimensions(natural, [-quarter, 0, 0]), [.58, .05, 1.14])
  assert.deepEqual(orientedDimensions(natural, [0, quarter, Math.PI]), [.05, 1.14, .58])
  const scene = buildProjectSnapshot()
  const asset = { ...scene.assets[0], dimensions: natural }
  const angles: Orientation[] = [[0, 0, 0], [0, 0, -quarter], [quarter, Math.PI, 0], [.2, -.75, -1.42], [-2.4, .45, 3.09]]
  for (const [pitch, rotation, roll] of angles) {
    const item: Fixture = { ...scene.fixtures[0], position: [1, .2, 4], rotation, pitch, roll, dimensions: [.64, .75, .21] }
    const { anchorScale, model: pose } = fixturePose(item, asset)
    const origin = new Group(), model = new Group()
    origin.position.fromArray(item.position)
    origin.scale.fromArray(anchorScale)
    origin.rotation.y = rotation
    origin.add(model)
    model.position.fromArray(pose.position)
    model.rotation.set(...pose.rotation)
    model.scale.fromArray(pose.scale)
    const box = new Box3(), fitted = item.dimensions!
    const height = fixtureDimensions(item, natural)[1]
    for (const x of [-.5, .5]) for (const y of [0, 1]) for (const z of [-.5, .5]) {
      const actual = model.localToWorld(new Vector3(x * natural[0], y * natural[1], z * natural[2]))
      const expected = new Vector3(x * fitted[0], (y - .5) * fitted[1], z * fitted[2])
        .applyEuler(new Euler(pitch, rotation, roll, 'YXZ')).add(origin.position)
      expected.y += height / 2
      close(actual.distanceTo(expected), 0)
      box.expandByPoint(actual)
    }
    const bounds = fixtureBounds(item, fitted)
    close(box.min.y, item.position[1])
    close(box.max.y, bounds.top)
    close(box.min.x, bounds.west)
    close(box.max.x, bounds.east)
    close(box.min.z, bounds.north)
    close(box.max.z, bounds.south)
  }
})

test('a default is copied only on placement and each instance and layout keeps its own pose', () => {
  const scene = buildProjectSnapshot()
  const base = scene.assets.find(asset => asset.id === 'fridge-freezer')!
  const original = structuredClone(scene.fixtures)
  base.defaultOrientation = [-quarter, quarter, 0]
  const first = addFixture(scene, base.id, 'new-item', 'living')
  const layoutId = getActiveLayout(first).id
  const fixture = first.fixtures.at(-1)!
  assert.equal(fixture.pitch, -quarter)
  assert.equal(fixture.rotation, quarter)
  assert.deepEqual(first.fixtures.slice(0, -1), original)
  const trial = duplicateLayout(first, 'new-layout', 'Different arrangements')
  const edited = orientFixture(trial, fixture.id, .3, -quarter)
  const turned = rotateFixture(edited, fixture.id, quarter)
  const copy = duplicateFixture(turned, fixture.id, 'copy')
  const saved = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(copy)))
  const clone = saved.fixtures.at(-1)!
  assert.equal(clone.pitch, .3)
  assert.equal(clone.roll, -quarter)
  close(clone.rotation, Math.PI)
  close(clone.position[1], fixture.position[1])
  assert.deepEqual(selectLayout(saved, layoutId).fixtures, first.fixtures)
  assert.deepEqual(saved.assets.find(asset => asset.id === base.id)?.defaultOrientation, [-quarter, quarter, 0])
  assert.throws(() => orientFixture(saved, 'b-washer', quarter, 0), /Fixed objects/)
  assert.throws(() => orientFixture(saved, 'copy', NaN, 0))
  assert.throws(() => orientFixture(saved, 'copy', 0, 361 * Math.PI / 180))
  assert.throws(() => updateFixture(saved, 'copy', { position: [clone.position[0], saved.geometry.ceiling.elevation, clone.position[2]] }), /above the ceiling/)
})

test('the lamp follows the rotated object and keeps the model floor-centre origin', () => {
  const item: Fixture = { ...buildProjectSnapshot().fixtures[0], position: [2, .5, 3], rotation: quarter, roll: -quarter,
    light: { enabled: true, offset: [0, .9, 0], kelvin: 2700, lumens: 10 } }
  const [x, y, z] = fixtureLightPosition(item, natural)!
  close(x, 2)
  close(y, .5 + natural[0] / 2)
  close(z, 3 - (.9 - natural[1] / 2))
})
