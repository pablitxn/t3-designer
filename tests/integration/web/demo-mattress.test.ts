import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { defaultDemoFixtures, demoAssets } from '../../../apps/web/src/data/demo-catalog.ts'
import { mattressFrameUrl, mattressGeometry } from '../../../apps/web/src/lib/demo-mattress.ts'

test('the furnished bedroom has a 140 × 200 cm mattress supported by slats inside the bed frame', () => {
  const frame = demoAssets.find(asset => asset.url === mattressFrameUrl)!
  assert.ok(defaultDemoFixtures.some(fixture => fixture.assetId === frame.id && fixture.roomId === 'bedroom-1'))
  const mesh = new Mesh(mattressGeometry(), new MeshBasicMaterial())
  mesh.geometry.computeBoundingBox()
  const bounds = mesh.geometry.boundingBox!
  const size = bounds.getSize(new Vector3())
  assert.ok(size.distanceTo(new Vector3(1.4, .24, 2)) < .0001)
  assert.ok(size.x < frame.dimensions[0] && bounds.max.y < frame.dimensions[1] && size.z < frame.dimensions[2])

  const surface = (x: number, z: number, fromAbove: boolean) => new Raycaster(
    new Vector3(x, fromAbove ? 1 : 0, z), new Vector3(0, fromAbove ? -1 : 1, 0),
  ).intersectObject(mesh)[0].point.y
  // The central slat rests on both side ledges and the centre bearer.
  for (const x of [-.685, 0, .685]) assert.ok(Math.abs(surface(x, 0, false) - .32) < .0001)
  assert.ok(Math.abs(surface(0, .05, false) - .336) < .0001)
  for (const x of [-.65, 0, .65]) {
    for (const z of [-.94, 0, .94]) assert.ok(surface(x, z, true) > .54)
  }
  mesh.geometry.dispose()
  mesh.material.dispose()
})
