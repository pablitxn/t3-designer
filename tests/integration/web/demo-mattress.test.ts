import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { defaultDemoFixtures, demoAssets } from '../../../apps/web/src/data/demo-catalog.ts'
import { brimnesMattressGeometry, cameronMattressGeometry, mattressFrameUrl, mattressGeometry } from '../../../apps/web/src/lib/demo-mattress.ts'
import { beddingGeometry } from '../../../apps/web/src/components/visit/bedding.ts'

test('the BRIMNES mattress rests on the LURÖY crowns without a second base and the throw clears the drawer fronts', () => {
  const mattress = brimnesMattressGeometry(), linen = beddingGeometry('brimnes')
  mattress.computeBoundingBox()
  linen.computeBoundingBox()
  const cover = mattress.boundingBox!, textile = linen.boundingBox!
  assert.ok(cover.getSize(new Vector3()).distanceTo(new Vector3(1.8, .224, 2)) < .0001)
  assert.ok(cover.getCenter(new Vector3()).distanceTo(new Vector3(0, .512, 0)) < .0001)
  assert.ok(textile.min.y > .47 && textile.max.y > cover.max.y)
  assert.ok(textile.min.x > -.93 && textile.max.x < .93)
  assert.ok(textile.min.x < -.90 && textile.max.x > .90)
  assert.ok(textile.min.z > -1.03 && textile.max.z < 1.03)
  mattress.dispose()
  linen.dispose()
})

test('the Cameron dressing clears the retainers, sits on the existing slats and fits inside the footprint', () => {
  const cover = cameronMattressGeometry(), linen = beddingGeometry('cameron')
  cover.computeBoundingBox()
  linen.computeBoundingBox()
  const mattress = cover.boundingBox!, bedding = linen.boundingBox!
  assert.ok(mattress.getSize(new Vector3()).distanceTo(new Vector3(1.40, .224, 1.90)) < .0001)
  assert.ok(Math.abs(mattress.min.y - .343) < .0001)
  assert.ok(mattress.min.z > -.932 && mattress.max.z < .98)
  assert.ok(bedding.min.z > -.95 && bedding.max.z < .98)
  assert.ok(bedding.min.x > -.7675 && bedding.max.x < .7675)
  assert.ok(bedding.min.y > .36 && bedding.max.y < 1.02)
  cover.dispose()
  linen.dispose()
})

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
