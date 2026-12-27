import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Parts } from '../../../apps/web/src/components/visit/parts.ts'
import { wardrobe } from '../../../apps/web/src/components/visit/wardrobe.ts'

// Synthetic wall spans include a full-height projection by the entrance.
const width = 3.6, height = 2.6, depth = .6, niche = .9, projection = .35
const front = depth / 2, left = -width / 2
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`)

test('the built-in fits around the projection and leaves the plan open in cutaway', () => {
  for (const cutaway of [false, true]) {
    const parts = new Parts()
    wardrobe(parts, width, height, depth, niche, projection, cutaway)
    const batches = parts.finish()
    assert.deepEqual(batches.map(batch => batch.surface), cutaway ? ['paint'] : ['paint', 'satin'])
    const { min, max } = batches[0].geometry.boundingBox!
    close(min.x, left)
    close(max.x, width / 2)
    close(min.y, 0)
    close(max.y, cutaway ? .98 : height)
    close(min.z, -front)
    close(max.z, front)
    for (const { geometry } of batches) {
      const positions = geometry.getAttribute('position')
      for (let i = 0; i < positions.count; i++) {
        if (positions.getX(i) < left + niche - 1e-6) assert.ok(positions.getZ(i) >= projection - front - 1e-6)
      }
    }
  }
})

test('the arched niche has actual shelf depth beside the deeper hanging bays', () => {
  const parts = new Parts()
  wardrobe(parts, width, height, depth, niche, projection, false)
  const walls = new Mesh(parts.finish()[0].geometry)
  function face(x: number, y: number) {
    return new Raycaster(new Vector3(left + x, y, 1), new Vector3(0, 0, -1)).intersectObject(walls)[0].point.z
  }
  close(face(.08, height - .12), front)
  const shallow = face(niche / 2, height - .12)
  close(shallow - face(niche + .3, height - .12), projection)
  close(face(.08, height - .4), shallow)
  assert.ok(face(niche / 2, 1) - shallow > .2)
})
