import { Box3, Group, Mesh, Vector3, type Object3D } from 'three'
import type { Orientation } from '@t3-designer/scene-schema'

/** One millimetre of export rounding at most. Never stretch a model to fit a label. */
const tolerance = .001

export function matchesSize(actual: readonly number[], authored: readonly number[]) {
  return actual.length === 3 && authored.length === 3 && actual.every((value, i) =>
    Number.isFinite(value) && value > 0 && authored[i] > 0 && Math.abs(value - authored[i]) <= tolerance)
}

/** The gallery centres for the camera. AR places the actual base on a detected surface. */
export function metricModel(source: Object3D, dimensions: readonly number[], orientation: Orientation) {
  source.updateWorldMatrix(true, true)
  const box = new Box3().setFromObject(source, true)
  if (!matchesSize(box.getSize(new Vector3()).toArray(), dimensions)
      || Math.abs(box.min.y) > tolerance || orientation.length !== 3 || !orientation.every(Number.isFinite)) return null

  const facing = new Group()
  const clone = source.clone(true)
  let supported = true
  clone.traverse(node => {
    if (node instanceof Mesh) {
      // Skinned and instanced geometry needs a separate static export path.
      if ('isSkinnedMesh' in node || 'isInstancedMesh' in node) supported = false
      node.castShadow = true
      node.receiveShadow = true
    }
  })
  if (!supported) return null
  facing.add(clone)
  facing.rotation.set(...orientation, 'YXZ')
  const rotated = new Box3().setFromObject(facing, true)
  const center = rotated.getCenter(new Vector3())
  facing.position.set(-center.x, -rotated.min.y, -center.z)
  const model = new Group()
  model.add(facing)
  model.updateMatrixWorld(true)
  return model
}

/** A horizontal hit can also be a table. The user must confirm the floor. */
export function floorPoint(matrix: ArrayLike<number>, eye: Vector3, result: Vector3) {
  if (!Number.isFinite(matrix[5]) || matrix[5] < .96 || matrix[13] > eye.y - .25) return false
  const distance = Math.hypot(matrix[12] - eye.x, matrix[13] - eye.y, matrix[14] - eye.z)
  if (!(distance >= .45 && distance <= 8)) return false
  result.set(matrix[12], matrix[13], matrix[14])
  return true
}

export function placeAt(anchor: Group, point: Vector3, eye: Vector3, turn: number) {
  anchor.position.copy(point)
  anchor.rotation.set(0, Math.atan2(eye.x - point.x, eye.z - point.z) + turn, 0)
  anchor.scale.setScalar(1)
}
