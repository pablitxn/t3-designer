import assert from 'node:assert/strict'
import test from 'node:test'
import { polygonBounds, wallLength } from '@t3-designer/geometry'
import { pointInEditorPolygon, ProjectSnapshotSchema } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { apartmentToSite } from '../../../apps/web/src/data/apartment-placement.ts'
import { demoFixtures } from '../../../apps/web/src/data/demo-catalog.ts'
import { previewApartment, previewFixture, previewFixtures, previewLayout, referencePosition } from '../../../apps/web/src/data/demo-preview.ts'
import { decodeDemoLayout, encodeDemoLayout, moveDemoFixture, originalDemoFixtures } from '../../../apps/web/src/lib/demo-layout.ts'
import { previewScene } from '../../../apps/web/src/lib/preview-scene.ts'
import { demoServiceView } from '../../../apps/web/src/walkthrough/demo-service-view.ts'
import { buildWalkWorld, findWalkSpawn, isWalkPositionFree, withWalkDoorStates } from '../../../apps/web/src/walkthrough/navigation.ts'
import { planWalkRoute } from '../../../apps/web/src/walkthrough/route.ts'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)

test('the public preview expands the walkable shell inside the target building without modifying its source', () => {
  const reference = buildProjectSnapshot()
  const original = structuredClone(reference)
  const scene = previewScene(reference, reference.fixtures)
  ProjectSnapshotSchema.parse(scene)
  assert.deepEqual(scene.fixtures.map(f => f.position), previewFixtures.map(f => f.position))
  assert.deepEqual(reference, original)
  const { bounds } = scene.placement
  close(bounds.width, reference.placement.bounds.width * 1.08 + .60)
  close(bounds.depth, reference.placement.bounds.depth * 1.05)
  close(bounds.maxZ, reference.placement.bounds.maxZ)
  assert.deepEqual(scene.geometry.floor.polygon, scene.apartment.perimeter)
  assert.deepEqual(scene.geometry.ceiling.polygon, scene.apartment.perimeter)
  assert.notDeepEqual(scene.geometry.walls, reference.geometry.walls)
  assert.deepEqual(scene.assets, reference.assets)
  for (const [i, wall] of scene.apartment.walls.entries()) {
    assert.equal(wall.height, reference.apartment.walls[i].height)
    assert.equal(wall.thickness, reference.apartment.walls[i].thickness)
    if (wall.kind !== 'exterior') continue
    for (const [x, z] of [wall.from, wall.to]) {
      // Include the outside face at the back where the margin is narrowest.
      const [east, , south] = apartmentToSite([x, 0, z === bounds.minZ ? z - wall.thickness / 2 : z])
      assert.ok(pointInEditorPolygon([east, south], scene.geometry.contextSections.apartmentBand), wall.id)
    }
  }
  for (const fixture of scene.fixtures) {
    const source = reference.fixtures.find(item => item.id === fixture.id.replace(/-extension$/, ''))!
    assert.equal(fixture.position[1], source.position[1])
    assert.equal(fixture.assetId, source.assetId)
    const room = scene.apartment.rooms.find(room => room.id === fixture.roomId)!
    assert.ok(pointInEditorPolygon([fixture.position[0], fixture.position[2]], room.polygon), fixture.id)
  }
  const kitchen = polygonBounds(scene.apartment.rooms.find(room => room.id === 'kitchen')!.polygon)
  const microwave = scene.fixtures.find(item => item.id === 'k-microwave')!
  const drawers = scene.fixtures.find(item => item.id === 'k-drawers')!
  close(drawers.position[2] - kitchen.min[1], .36)
  close(microwave.position[0], drawers.position[0])
  close(microwave.position[2], drawers.position[2])
})

test('the shower screen follows the tray rim, with the drain against the tiled wall', () => {
  const tray = previewFixtures.find(item => item.id === 'b-shower')!
  const screen = previewFixtures.find(item => item.id === 'b-glass')!
  const south = previewApartment.walls.find(wall => wall.id === 'bathroom-south')!
  close(tray.position[0] - .40, screen.position[0] + .04)
  close(tray.position[2], screen.position[2])
  close(tray.rotation, -Math.PI / 2)
  close(screen.rotation, Math.PI / 2)
  close(tray.position[2] + .40 + .02, south.from[1] - south.thickness / 2)
  close(tray.position[0] + .40 + .02, south.to[0] - south.thickness / 2)
})

test('both counters have a full extra module, a clear aisle and a window clear of the fridge', () => {
  const at = (id: string) => previewFixtures.find(f => f.id === id)!.position
  for (const id of ['k-drawers', 'k-south-cabinet']) {
    const extra = at(id + '-extension')
    close(extra[0] - at(id)[0], .60)
    close(extra[2], at(id)[2])
    assert.ok(!previewLayout(originalDemoFixtures().filter(f => f.id !== id)).some(f => f.id === id + '-extension'))
  }
  assert.ok(at('k-south-cabinet')[2] - at('k-drawers')[2] - .60 > .98)
  assert.ok(at('k-fridge')[0] - at('k-south-cabinet-extension')[0] > .60)
  const window = previewApartment.windows.find(item => item.id === 'kitchen-window')!
  const wall = previewApartment.walls.find(item => item.id === window.wallId)!
  assert.ok(wall.from[0] - window.offset < at('k-fridge')[0] - .30)
})

test('preview openings clear their casings and account for jambs and open leaves', () => {
  const minimum: Record<string, number> = {
    'main-entry': .86, 'entrance-living': .94, 'kitchen-passage': 1.94,
    'bedroom-1-entry': .84, 'bedroom-2-entry': .84, 'bathroom-entry': .84,
    'closet-entry': .79, 'wc-entry': .73,
  }
  assert.equal(previewApartment.doors.length, Object.keys(minimum).length)
  for (const door of previewApartment.doors) {
    const wall = previewApartment.walls.find(item => item.id === door.wallId)!
    assert.ok(door.offset > .0525 && door.offset + door.width + .0525 < wallLength(wall), door.id)
    const reduction = door.appearance === 'passage' ? .056 : .028 + .024 + .035 / 2
    assert.ok(door.width - reduction >= minimum[door.id], door.id)
  }
  const service = previewApartment.walls.find(item => item.id === 'entrance-service')!
  const partition = previewApartment.walls.find(item => item.id === 'wc-east')!
  const wc = previewApartment.doors.find(door => door.id === 'wc-entry')!
  const bath = previewApartment.doors.find(door => door.id === 'bathroom-entry')!
  const washer = previewFixtures.find(item => item.id === 'b-washer')!
  assert.ok(service.from[0] + wc.offset + wc.width + .0525 < partition.from[0] - partition.thickness / 2)
  assert.ok(service.from[0] + bath.offset - .0525 > washer.position[0] + .30)
})

test('all eight rooms are accessible from the entrance with the main door either open or closed', () => {
  const reference = buildProjectSnapshot()
  const world = buildWalkWorld(previewScene(reference, reference.fixtures))
  for (const openness of [0, 1]) {
    const visit = withWalkDoorStates(world, { 'main-entry': openness })
    const [x, z] = findWalkSpawn(visit)!.position
    assert.ok(x < 0)
    for (const room of visit.rooms) {
      assert.ok(planWalkRoute(visit, { x, z, eyeHeight: 1.65, feetOffset: 0 }, { roomId: room.id }), room.id)
    }
  }
})

test('the kitchen and bathroom entry views are reachable and avoid a moved appliance', () => {
  const reference = buildProjectSnapshot()
  const world = buildWalkWorld(previewScene(reference, reference.fixtures))
  const start = { x: 3.2, z: 4.2, eyeHeight: 1.65, feetOffset: 0 }
  for (const id of ['bathroom', 'kitchen']) {
    const view = demoServiceView(world, id, start.eyeHeight)!
    assert.ok(pointInEditorPolygon(view.position, world.rooms.find(r => r.id === id)!.polygon))
    assert.ok(isWalkPositionFree(world, view.position))
    assert.ok(planWalkRoute(world, start, { point: view.position }))
    const [x, z] = view.position
    const moved = moveDemoFixture(originalDemoFixtures(), 'k-fridge', { position: referencePosition('k-fridge', [x, .015, z]) })
    const blocked = buildWalkWorld(previewScene(reference, moved))
    assert.equal(demoServiceView(blocked, id, start.eyeHeight), undefined)
  }
  assert.ok(planWalkRoute(world, start, { point: [2.05, 5.4] }))
  assert.ok(planWalkRoute(world, start, { point: [0, 6.25] }))
})

test('stored placements, rotated presets and a move across rooms round trip through preview coordinates', () => {
  for (const fixture of demoFixtures) {
    const placed = previewFixture({ ...fixture, rotation: Math.PI / 2 })
    referencePosition(fixture.id, placed.position).forEach((value, i) => close(value, fixture.position[i]))
    if (fixture.mobility === 'fixed') continue
    const [x, y, z] = placed.position
    const shifted = referencePosition(fixture.id, [x + .01, y, z])
    assert.ok(shifted[0] > fixture.position[0] && shifted[0] < fixture.position[0] + .02, fixture.id)
    close(shifted[2], fixture.position[2])
    close(previewFixture({ ...fixture, position: shifted }).position[0], x + .01)
  }
  const id = 'living-table'
  const point: [number, number, number] = [6.8, .015, 1.3]
  const moved = moveDemoFixture(originalDemoFixtures(), id, { position: referencePosition(id, point) })
  const saved = decodeDemoLayout(encodeDemoLayout(moved))
  assert.equal(saved.status, 'saved')
  const table = previewFixture(saved.fixtures.find(f => f.id === id)!)
  assert.equal(table.roomId, 'bedroom-2')
  table.position.forEach((value, i) => close(value, point[i]))
})
