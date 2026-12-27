import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Shape, ShapeGeometry, Vector3, type Camera, type WebGLRenderer } from 'three'
import { glassMirror } from '../../../apps/web/src/lib/walk-mirror.ts'

test('a rotated wall mirror preserves its asymmetric contour and reflects across the glass, including its recess', () => {
  const shape = new Shape()
  shape.moveTo(-.25, .32).bezierCurveTo(-.1, 1.24, .26, 1.10, .19, .46).lineTo(.12, .02).closePath()
  const glass = new Mesh(new ShapeGeometry(shape).translate(0, 0, -.0097), new MeshBasicMaterial())
  const source = glass.geometry.attributes.position
  const original = source.array.slice()
  const pane = glassMirror(glass.geometry)
  glass.add(pane)
  glass.rotation.y = Math.PI / 2
  glass.position.set(1.7, .85, 2.9)
  glass.updateMatrixWorld()
  const positions = pane.geometry.attributes.position
  assert.deepEqual(pane.geometry.index?.array, glass.geometry.index?.array)
  for (let i = 0; i < source.count; i++) {
    const vertex = new Vector3().fromBufferAttribute(positions, i)
    assert.ok(Math.abs(vertex.z) < 1e-7)
    const expected = new Vector3().fromBufferAttribute(source, i).add(new Vector3(0, 0, .0004))
    assert.ok(vertex.add(pane.position).distanceTo(expected) < 1e-7)
  }
  const scene = new Scene(), camera = new PerspectiveCamera(60, 1.5, .04, 600)
  const center = pane.getWorldPosition(new Vector3())
  let nested = false
  const views: Vector3[] = []
  const renderer = {
    xr: {}, shadowMap: {}, state: { buffers: { depth: { setMask() {} } } },
    getRenderTarget: () => nested ? pane.getRenderTarget() : null,
    setRenderTarget() {},
    render(_: Scene, reflected: Camera) { views.push(reflected.position.clone()) },
  } as unknown as WebGLRenderer
  function draw(distance: number) {
    camera.position.copy(center).add(new Vector3(distance, .1, .2))
    camera.lookAt(center)
    camera.updateMatrixWorld()
    pane.onBeforeRender(renderer, scene, camera, pane.geometry, glass.material, new Group())
    return pane.geometry.drawRange.count
  }
  assert.equal(draw(1), Infinity)
  assert.ok(views[0].distanceTo(center.clone().add(new Vector3(-1, .1, .2))) < 1e-7)
  assert.equal(draw(5), 0)
  nested = true
  assert.equal(draw(1), 0)
  nested = false
  scene.overrideMaterial = new MeshBasicMaterial()
  assert.equal(draw(1), 0)
  scene.overrideMaterial = null
  assert.equal(draw(2), Infinity)
  assert.equal(views.length, 2)
  assert.deepEqual(source.array, original)
  assert.equal(glass.geometry.drawRange.count, Infinity)
  pane.geometry.dispose()
  pane.dispose()
})
