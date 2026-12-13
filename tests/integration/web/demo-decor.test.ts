import assert from 'node:assert/strict'
import test from 'node:test'
import { polygonCentroid, segmentWall, wallLength } from '@t3-designer/geometry'
import type { Fixture } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { demoAssets, demoFixtureCatalog, demoFixtures } from '../../../apps/web/src/data/demo-catalog.ts'
import { printWallSpans } from '../../../apps/web/src/data/demo-decor.ts'
import { previewApartment, previewLayout, referencePosition } from '../../../apps/web/src/data/demo-preview.ts'
import { t3Apartment } from '../../../apps/web/src/data/t3.ts'
import { decodeDemoLayout, encodeDemoLayout, moveDemoFixture } from '../../../apps/web/src/lib/demo-layout.ts'
import { previewScene } from '../../../apps/web/src/lib/preview-scene.ts'
import { buildWalkWorld, isWalkPositionFree } from '../../../apps/web/src/walkthrough/navigation.ts'

const find = (fixtures: Fixture[], id: string) => fixtures.find(item => item.id === id)!
const full = previewLayout(demoFixtures)
const close = (a: number, b: number) => Math.abs(a - b) < 1e-6

test('cutaway walls support the visible prints once per solid span', () => {
  const spans = printWallSpans(previewApartment, full)
  assert.equal(spans.length, 2)
  assert.ok(spans.every(([, span]) => span.size[1] + 1 > 1.89))
  const print = find(full, 'demo-rodalm-v1')
  const second = { ...find(full, 'demo-fiskbo-v1'), roomId: print.roomId, position: print.position }
  assert.equal(printWallSpans(previewApartment, [print, second]).length, 1)
  assert.deepEqual(printWallSpans(previewApartment, [find(full, 'living-table')]), [])
})

test('prints turn towards the room and keep the full frame on a solid wall after a move and reload', () => {
  for (const { fixture, asset } of demoFixtureCatalog.filter(item => item.category === 'art')) {
    const [w, h, d] = asset.dimensions
    const turned = moveDemoFixture([fixture], fixture.id, { rotation: fixture.rotation + Math.PI / 2 })[0]
    assert.equal(turned.rotation, Math.PI)
    const reversed = moveDemoFixture([turned], turned.id, { rotation: turned.rotation - Math.PI / 2 })[0]
    assert.equal(reversed.rotation, fixture.rotation)
    assert.notDeepEqual(turned.position, fixture.position)
    for (const room of t3Apartment.rooms) {
      const [cx, cz] = polygonCentroid(room.polygon)
      const moved = moveDemoFixture(demoFixtures, fixture.id, { position: [cx, fixture.position[1], cz] })
      const saved = encodeDemoLayout(moved)
      const restored = decodeDemoLayout(saved)
      assert.equal(restored.status, 'saved')
      assert.equal(encodeDemoLayout(restored.fixtures), saved)
      const print = find(previewLayout(restored.fixtures), fixture.id)
      assert.equal(print.roomId, room.id)
      const [x, y, z] = print.position
      assert.equal(y, fixture.position[1])
      assert.ok(previewApartment.walls.some(wall => {
        const length = wallLength(wall)
        const ux = (wall.to[0] - wall.from[0]) / length, uz = (wall.to[1] - wall.from[1]) / length
        const dx = x - wall.from[0], dz = z - wall.from[1]
        const nx = Math.sin(print.rotation), nz = Math.cos(print.rotation)
        if (!close(nx * ux + nz * uz, 0) || !close(dx * nx + dz * nz, (d + wall.thickness) / 2 + .001)) return false
        const along = dx * ux + dz * uz
        return segmentWall(wall, [...previewApartment.doors, ...previewApartment.windows]).some(span =>
          span.offset <= along - w / 2 && span.offset + span.length >= along + w / 2 &&
          span.bottom <= y && span.bottom + span.height >= y + h)
      }), `${asset.id} must be supported in ${room.id}`)
    }
  }
})

test('decor rests on the low table only while fully supported and keeps its canonical storage height', () => {
  const table = find(full, 'living-table')
  const hidden = previewLayout(demoFixtures.filter(item => item.id !== table.id))
  for (const { fixture, asset } of demoFixtureCatalog.filter(item => item.category === 'decor')) {
    const { position } = find(full, fixture.id)
    assert.equal(position[1], table.position[1] + .48)
    for (const axis of [0, 2]) assert.ok(Math.abs(position[axis] - table.position[axis]) + asset.dimensions[axis] / 2 <= .325)
    assert.equal(find(hidden, fixture.id).position[1], fixture.position[1])
    assert.throws(() => moveDemoFixture(demoFixtures, fixture.id, { position }), /Invalid placement/)
    const nearEdge = referencePosition(fixture.id, [table.position[0] + .3, position[1], table.position[2]])
    const moved = moveDemoFixture(demoFixtures, fixture.id, { position: nearEdge })
    assert.equal(find(previewLayout(moved), fixture.id).position[1], fixture.position[1])
  }
  assert.deepEqual(JSON.parse(encodeDemoLayout(demoFixtures)!).placements, [])
})

test('both rugs render without blocking a walk, while movable furniture still blocks it', () => {
  const reference = buildProjectSnapshot()
  const rugs = demoFixtureCatalog.filter(item => item.category === 'rugs').map(item => item.fixture)
  const scene = previewScene(reference, rugs)
  scene.assets = demoAssets.map(asset => ({ ...asset, repoPath: `apps/web/public${asset.url}` }))
  const world = buildWalkWorld(scene)
  assert.equal(scene.fixtures.length, 2)
  assert.deepEqual(world.blockers, buildWalkWorld({ ...scene, fixtures: [] }).blockers)
  for (const { position: [x, , z] } of scene.fixtures) {
    const chair = { ...find(full, 'demo-lomsk-v1'), position: [x, .015, z] as Fixture['position'] }
    assert.ok(isWalkPositionFree(world, [x, z]))
    assert.equal(isWalkPositionFree(buildWalkWorld({ ...scene, fixtures: [...scene.fixtures, chair] }), [x, z]), false)
  }
})
