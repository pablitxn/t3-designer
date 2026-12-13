import assert from 'node:assert/strict'
import test from 'node:test'
import { nearTree, treeClearance, type Tree } from '../../../apps/web/src/lib/site-trees.ts'

test('planting keeps exact road and footprint distances after rejecting distant bounds', () => {
  const { nearRoad, nearBuilding } = treeClearance({
    roads: [
      { points: [[0, 0], [0, 0], [0, 12], [12, 12]], width: 4 },
      { points: [[20, 0], [20, 12]], width: 2 },
    ],
    buildings: [
      { footprint: [[0, 0], [10, 0], [10, 3], [3, 3], [3, 10], [0, 10]], isTarget: true },
      { footprint: [[20, 0], [24, 0], [24, 4], [20, 4]], isTarget: false },
    ],
  })
  assert.equal(nearRoad([-2.9, 6], 1), true)
  assert.equal(nearRoad([-3, 6], 1), false)
  assert.equal(nearRoad([6, 6], 1), false, 'inside the bounds but away from the bend')
  assert.equal(nearRoad([21.9, 12], 1), true)
  assert.equal(nearBuilding([1, 1], 0), true)
  assert.equal(nearBuilding([6, 6], 2), false, 'inside the notch of a concave footprint')
  assert.equal(nearBuilding([-4, 2], 1, 5), true)
  assert.equal(nearBuilding([18, 2], 1, 5), false)
  assert.equal(nearBuilding([19.1, 2], 1), true)
})

test('crown spacing preserves circular overlap and accepts exact tangency', () => {
  const trees: Tree[] = [{ position: [1, 2], radius: 3, height: 8, seed: 1 }]
  assert.equal(nearTree([4, 6], trees, 2), false)
  assert.equal(nearTree([4, 5], trees, 2), true)
  assert.equal(nearTree([4, 5], trees, 2, .8), false)
})
