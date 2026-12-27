import { Vector3, type BufferGeometry } from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

/** The original silvered GLB stays behind the overlay for distant views
 * and for mirrors seen in another mirror. Each overlay owns its geometry. */
export function walkMirror(geometry: BufferGeometry, range = Infinity) {
  const pane = new Reflector(geometry, {
    color: 0xb5b7b2, textureWidth: 768, textureHeight: 768, multisample: 0,
  })
  const reflect = pane.onBeforeRender
  const eye = new Vector3(), center = new Vector3()
  pane.onBeforeRender = function (renderer, scene, camera, ...args) {
    // Test the final pose after the walk controller and frustum culling.
    // Skipping just the update would still draw the previous camera's image.
    const active = !renderer.getRenderTarget() && !scene.overrideMaterial &&
      eye.setFromMatrixPosition(camera.matrixWorld).distanceToSquared(center.setFromMatrixPosition(this.matrixWorld)) < range * range
    geometry.setDrawRange(0, active ? Infinity : 0)
    if (active) reflect.call(this, renderer, scene, camera, ...args)
  }
  pane.raycast = () => {}
  return pane
}

/** Reflector uses its local origin as the clipping plane. Rebase the
 * authored +Z face without moving the shared, floor-centred GLB. */
export function glassMirror(source: BufferGeometry) {
  const face = source.clone()
  face.computeBoundingBox()
  const center = face.boundingBox!.getCenter(new Vector3())
  face.translate(-center.x, -center.y, -center.z)
  const pane = walkMirror(face, 3.5)
  pane.position.copy(center)
  pane.position.z += .0004
  return pane
}
