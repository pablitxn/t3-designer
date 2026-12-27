import assert from 'node:assert/strict'
import test from 'node:test'
import { hmRiceLampUrl } from '@t3-designer/asset-schema'
import { defaultDesignCustomization, type Point2D, type Wall } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { bakeInteriorLight } from '../../../apps/web/src/walkthrough/interior-light.ts'

function scene() {
  const snapshot = buildProjectSnapshot()
  const perimeter: Point2D[] = [[0, 0], [8, 0], [8, 6], [0, 6]]
  delete snapshot.apartment.balcony
  snapshot.apartment.perimeter = perimeter
  snapshot.apartment.walls = perimeter.map((from, i): Wall => ({
    from, to: perimeter[(i + 1) % 4], id: String(i), height: 2.7, thickness: .12, estimated: true, kind: 'exterior',
  }))
  snapshot.apartment.windows = [{ id: 'outside', wallId: '0', width: 1.8, offset: 1, height: 1.4, sillHeight: .8, estimated: true }]
  snapshot.apartment.doors = []
  snapshot.fixtures = []
  snapshot.customization = defaultDesignCustomization()
  return snapshot
}

function sample(map: ReturnType<typeof bakeInteriorLight>, x: number, z: number) {
  const i = Math.floor((x - map.left) * map.scale) + Math.floor((z - map.top) * map.scale) * map.width
  const [floor, ceiling, sky] = map.pixels.subarray(i * 4, i * 4 + 3)
  return { floor, ceiling, sky }
}

test('indirect daylight follows openings, widths, closures and changed partitions', () => {
  const snapshot = scene()
  const open = bakeInteriorLight(snapshot, {})
  assert.ok(sample(open, 2, .5).sky > sample(open, 2, 4).sky)
  snapshot.apartment.walls.push({ id: 'divider', kind: 'interior', from: [0, 2], to: [8, 2], height: 2.7, thickness: .12, estimated: true })
  snapshot.apartment.doors = [{ id: 'door', wallId: 'divider', width: 1.1, offset: 1.45, height: 2.1, estimated: true, locationConfidence: 'schematic', opensToward: 1, hinge: 'start' }]
  const through = bakeInteriorLight(snapshot, { door: 1 })
  const shut = bakeInteriorLight(snapshot, { door: 0 })
  assert.ok(sample(through, 2, 3).sky > sample(shut, 2, 3).sky)
  assert.ok(sample(shut, 2, 2).floor > sample(through, 2, 2).floor)
  snapshot.customization!.windows.outside = { style: 'fixed', frameColor: '#ffffff', covering: 'shutter', coveringColor: '#ffffff', closure: 1 }
  assert.equal(sample(bakeInteriorLight(snapshot, {}), 2, .5).sky, 0)
})

test('contact shading moves and rotates with the authored furniture, independently from the ceiling', () => {
  const snapshot = scene()
  snapshot.assets[0].dimensions = [1.8, .8, .2]
  snapshot.fixtures = [{ ...buildProjectSnapshot().fixtures[0], assetId: snapshot.assets[0].id, position: [3, .01, 3], rotation: 0 }]
  const initial = bakeInteriorLight(snapshot, {})
  assert.ok(sample(initial, 3.7, 3).floor > 200)
  assert.equal(sample(initial, 3.7, 3).ceiling, 0)
  snapshot.fixtures[0].position = [6, .01, 3]
  snapshot.fixtures[0].rotation = Math.PI / 2
  const moved = bakeInteriorLight(snapshot, {})
  assert.equal(sample(moved, 3.7, 3).floor, 0)
  assert.ok(sample(moved, 6, 3.7).floor > 200)
  assert.equal(sample(moved, 6.7, 3).floor, 0)
})

test('rice paper keeps floor contact without shading the entire wall above it', () => {
  const snapshot = scene()
  const asset = snapshot.assets[0]
  asset.url = '/api/projects/28c4abf5-561b-4899-b811-820b81efbd40/assets/bbc4615a-f97c-45fb-9a7c-59d9f57b97c5/files/model.glb'
  asset.dimensions = [.369, 1.214, .369]
  const empty = bakeInteriorLight(snapshot, {})
  snapshot.fixtures = [{ ...buildProjectSnapshot().fixtures[0], assetId: asset.id, position: [2, .006, 1.2], rotation: 0 }]
  const opaque = bakeInteriorLight(snapshot, {})
  asset.evidence = hmRiceLampUrl
  const paper = bakeInteriorLight(snapshot, {})
  const centre = 4 * (Math.floor((2 - paper.left) * paper.scale) + Math.floor((1.2 - paper.top) * paper.scale) * paper.width)
  assert.ok(paper.pixels[centre] > 200)
  assert.equal(paper.pixels[centre], opaque.pixels[centre])
  assert.ok(opaque.pixels[centre + 3] > 200)
  assert.equal(paper.pixels[centre + 3], 0)
  assert.equal(paper.pixels[centre + 2], empty.pixels[centre + 2])
})
