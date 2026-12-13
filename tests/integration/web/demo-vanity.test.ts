import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { previewFixtures } from '../../../apps/web/src/data/demo-preview.ts'
import { vanityWorktop } from '../../../apps/web/src/lib/demo-vanity.ts'

test('one continuous worktop clears the washer, seats the steel basin and stops before the glass', () => {
  const washer = previewFixtures.find(item => item.id === 'b-washer')!
  const [x, y, z] = previewFixtures.find(item => item.id === 'b-vanity')!.position
  const glass = previewFixtures.find(item => item.id === 'b-glass')!
  const top = new Mesh(vanityWorktop(washer.position[2] - z), new MeshBasicMaterial())
  top.position.set(...washer.position)
  top.rotation.y = washer.rotation
  const bounds = new Box3().setFromObject(top, true)
  assert.ok(bounds.min.y > washer.position[1] + .85)
  assert.ok(bounds.max.y > y + .765 && bounds.max.y < y + .772)
  assert.ok(bounds.max.z < glass.position[2] - .04)
  const hit = (dx: number, dz: number) =>
    new Raycaster(new Vector3(x + dx, 1, z + dz), new Vector3(0, -1, 0)).intersectObject(top).length > 0
  for (const dz of [-.61, -.305, -.19, .19]) assert.ok(hit(0, dz))
  for (const dx of [-.17, 0, .17]) assert.ok(!hit(dx, 0))
  top.geometry.dispose()
  top.material.dispose()
})
