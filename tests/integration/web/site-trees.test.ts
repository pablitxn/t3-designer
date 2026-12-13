import assert from 'node:assert/strict'
import test from 'node:test'
import { pointInEditorPolygon, type Point2D } from '@t3-designer/scene-schema'
import { Line3, Vector3 } from 'three'
import { SITE_BUILDINGS as buildings, SITE_PARCEL as parcel, SITE_ROADS as roads } from '../../../apps/web/src/data/building-site.ts'
import { gardenBorder, siteTrees, treeShade, type Tree } from '../../../apps/web/src/lib/site-trees.ts'

function distance(point: Point2D, a: Point2D, b: Point2D) {
  const line = new Line3(new Vector3(...a), new Vector3(...b))
  const p = new Vector3(...point)
  return p.distanceTo(line.closestPointToPoint(p, true, new Vector3()))
}

test('the public grove has a stable, bounded layout and greenery within view of the apartment', () => {
  const trees = siteTrees({ buildings, roads })
  assert.deepEqual(trees, siteTrees({ buildings: [...buildings].reverse(), roads: [...roads].reverse() }))
  assert.ok(trees.length <= 120)
  assert.ok(trees.filter(tree => Math.hypot(...tree.position) < 32).length >= 8)
  assert.ok(trees.some(tree => tree.height > 10))
  assert.ok(trees.some(tree => tree.height < 6))
})

test('illustrative crowns clear the target, surrounding buildings, paths and road edges across seeds', () => {
  for (const seed of [143, 7, 0xffffffff]) {
    const trees = siteTrees({ buildings, roads }, seed)
    assert.ok(trees.length > 0 && trees.length <= 120)
    for (const { position, radius } of trees) {
      for (const { footprint, isTarget } of buildings) {
        assert.ok(!pointInEditorPolygon(position, footprint))
        footprint.forEach((point, i) => {
          assert.ok(distance(position, point, footprint[(i + 1) % footprint.length]) >= radius + (isTarget ? 5 : 1))
        })
      }
      for (const { points, width } of roads) {
        for (let i = 1; i < points.length; i++) {
          assert.ok(distance(position, points[i - 1], points[i]) >= width / 2 + radius + .5)
        }
      }
    }
  }
})

test('unregistered and fully occupied sites remain empty', () => {
  assert.deepEqual(siteTrees({ buildings: [], roads: [] }), [])
  const footprint: Point2D[] = [[-150, -150], [150, -150], [150, 150], [-150, 150]]
  assert.deepEqual(siteTrees({ buildings: [{ isTarget: true, footprint }], roads: [] }), [])
})

test('garden beds leave paths clear and fit entirely inside the plot', () => {
  const border = gardenBorder({ buildings, roads }, parcel.footprint)
  assert.ok(border.length > 0 && border.length <= 72)
  for (const { position, radius } of border) {
    assert.ok(pointInEditorPolygon(position, parcel.footprint))
    parcel.footprint.forEach((point, i, ring) => {
      assert.ok(distance(position, point, ring[(i + 1) % ring.length]) >= radius)
    })
    for (const { footprint, isTarget } of buildings) {
      assert.ok(!pointInEditorPolygon(position, footprint))
      footprint.forEach((point, i) => {
        assert.ok(distance(position, point, footprint[(i + 1) % footprint.length]) >= (isTarget ? 2.7 : 3.8))
      })
    }
  }
  assert.deepEqual(gardenBorder({ buildings, roads: [{ points: [[-90, 0], [90, 0]], width: 100 }] }, parcel.footprint), [])
})

test('crown shade follows the site sun, stays bounded at sunrise and disappears at night', () => {
  const tree: Tree = { position: [10, 8], radius: 2, height: 7, seed: 1 }
  const overhead = treeShade(tree, { direction: [0, 1, 0], altitude: 90, azimuth: 0, isDaylight: true })!
  assert.deepEqual([overhead.x, overhead.z], tree.position)
  assert.equal(overhead.width, overhead.length)
  const east = treeShade(tree, { direction: [Math.SQRT1_2, Math.SQRT1_2, 0], altitude: 45, azimuth: 90, isDaylight: true })!
  assert.ok(east.x < overhead.x && east.z === overhead.z)
  assert.ok(east.length > overhead.length && east.width === overhead.width)
  const dawn = treeShade(tree, { direction: [0, .001, -Math.sqrt(1 - .001 ** 2)], altitude: .0573, azimuth: 0, isDaylight: true })!
  assert.ok(dawn.z > overhead.z && dawn.z - overhead.z < 4 * tree.height)
  assert.ok(dawn.opacity > 0 && dawn.opacity < overhead.opacity)
  assert.equal(treeShade(tree, { direction: [0, -1, 0], altitude: -90, azimuth: 0, isDaylight: false }), null)
})
