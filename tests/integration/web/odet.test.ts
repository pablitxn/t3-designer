import assert from 'node:assert/strict'
import test from 'node:test'
import { SITE_BUILDINGS, type SitePoint } from '../../../apps/web/src/data/building-site.ts'
import { bankX, bridges, eastBank, shoreClearance, westBank } from '../../../apps/web/src/data/odet.ts'
import { outerBuildings, outerRoads } from '../../../apps/web/src/data/odet-blocks.ts'
import { extendedBlocks, extendedStreets } from '../../../apps/web/src/data/odet-extension.ts'
import { district, districtRoads, riverTrees } from '../../../apps/web/src/lib/riverside.ts'
import { treeClearance } from '../../../apps/web/src/lib/site-trees.ts'

const { nearBuilding } = treeClearance({ buildings: district, roads: [] })

function* samples(points: SitePoint[]) {
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1], [u, v] = points[i]
    const steps = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) * 4))
    for (let j = 0; j <= steps; j++) {
      yield [x + (u - x) * j / steps, z + (v - z) * j / steps] as SitePoint
    }
  }
}

test('the Odet scenery preserves the original study and keeps both quays clear of buildings', () => {
  assert.equal(SITE_BUILDINGS.length, 99)
  assert.deepEqual(district.slice(0, SITE_BUILDINGS.length), SITE_BUILDINGS)
  assert.equal(extendedBlocks.length, 518)
  assert.equal(extendedStreets.length, 164)
  assert.equal(outerBuildings.length, 194 + extendedBlocks.length)
  assert.equal(outerRoads.length, 96 + extendedStreets.length)
  assert.equal(district.length, 812)
  assert.ok(outerBuildings.every(b => !b.isTarget && !b.rnbId && b.height > 0))
  assert.equal(new Set(district.map(b => b.id)).size, district.length)
  for (const { id, footprint } of district) {
    for (const point of samples([...footprint, footprint[0]])) assert.ok(shoreClearance(point) > 3, id)
  }
})

test('street centerlines stay on land and outside the building footprints', () => {
  for (const { points, id } of districtRoads) {
    for (const point of samples(points)) {
      assert.ok(shoreClearance(point) >= -1e-6, id + ' crosses the Odet at ' + point)
      assert.ok(!nearBuilding(point, 0), id + ' crosses a building at ' + point)
    }
  }
})

test('each footbridge spans the river and lands on the two retaining walls', () => {
  assert.equal(bridges.length, 9)
  for (const { a, b } of bridges) {
    assert.equal(a[0], bankX(eastBank, a[1]))
    assert.equal(b[0], bankX(westBank, b[1]))
    const length = Math.hypot(a[0] - b[0], a[1] - b[1])
    assert.ok(length > 16 && length < 24)
    for (const point of samples([a, b])) assert.ok(shoreClearance(point) < 1e-6)
  }
})

test('riverside planting is repeatable and stays clear of the water and buildings', () => {
  assert.deepEqual(riverTrees(), riverTrees(413))
  for (const seed of [413, 7, 0xffffffff]) {
    const trees = riverTrees(seed)
    assert.ok(trees.length > 200 && trees.length <= 310)
    for (const { position, radius } of trees) {
      assert.ok(shoreClearance(position) > radius)
      assert.ok(!nearBuilding(position, radius))
    }
  }
})
