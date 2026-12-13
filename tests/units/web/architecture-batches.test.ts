import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Texture } from 'three'
import { batchArchitecture } from '../../../apps/web/src/lib/architecture-batches.ts'
import { applyShadowOnlyMaterials } from '../../../apps/web/src/lib/shadow-only.ts'

test('architectural batches preserve mirrored door bounds, winding and shared materials', () => {
  const root = new Group(), hinge = new Group()
  root.position.set(13, 4, -10)
  root.rotation.y = Math.PI / 3
  hinge.scale.x = -1
  hinge.rotation.y = .45
  root.add(hinge)
  const panels = [1, 2, 3].map(width => {
    const panel = new Mesh(new BoxGeometry(width, .6, .03), new MeshStandardMaterial({ roughness: .7 }))
    panel.position.set(width, width / 2, .15)
    panel.castShadow = true
    hinge.add(panel)
    return panel
  })
  const restore = batchArchitecture(root)
  const batch = root.children.find(child => child instanceof InstancedMesh)
  assert.ok(batch)
  assert.equal(batch.castShadow, true)
  assert.equal(batch.count, panels.length)
  batch.updateWorldMatrix(true, false)
  const matrix = new Matrix4()
  panels.forEach((panel, index) => {
    assert.equal(panel.visible, false)
    batch.getMatrixAt(index, matrix)
    assert.ok(matrix.determinant() > 0)
    const expected = new Box3().setFromObject(panel)
    const actual = new Box3().setFromBufferAttribute(batch.geometry.attributes.position)
      .applyMatrix4(matrix.premultiply(batch.matrixWorld))
    for (const corner of ['min', 'max'] as const) assert.ok(expected[corner].distanceTo(actual[corner]) < 1e-5)
  })
  const original = batch.material
  const show = applyShadowOnlyMaterials(root)
  assert.notEqual(batch.material, original)
  show()
  assert.equal(batch.material, original)
  restore()
  assert.equal(root.children.length, 1)
  assert.ok(panels.every(panel => panel.visible))
})

test('glass, maps, custom shaders and different shadow flags stay independent', () => {
  const root = new Group()
  const boxes = Array.from({ length: 10 }, () => new Mesh(new BoxGeometry(), new MeshStandardMaterial()))
  root.add(...boxes)
  boxes[0].visible = false
  boxes[1].castShadow = true
  boxes[2].receiveShadow = true
  boxes[3].material.roughness = .2
  for (const i of [4, 5]) boxes[i].material.transparent = true
  for (const i of [6, 7]) boxes[i].material.map = new Texture()
  for (const i of [8, 9]) boxes[i].material.onBeforeCompile = () => {}
  const restore = batchArchitecture(root)
  assert.equal(root.children.length, 10)
  restore()
  assert.equal(boxes[0].visible, false)
  assert.ok(boxes.slice(1).every(box => box.visible))
})
