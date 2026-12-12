import type { Point2D } from '@t3-designer/scene-schema'
import { Raycaster, Vector2, type Camera, type Object3D } from 'three'
import { moveWalkBody, walkLevelAtPosition, WALK_EYE_HEIGHT, type WalkSpawn, type WalkVerticalState, type WalkWorld } from './navigation.ts'
import { isGroundedWalkPosition, type WalkDestination, type WalkWaypoint } from './route.ts'

export type WalkPose = { x: number; z: number; yaw: number; pitch: number; eyeHeight: number; feetOffset: number; grounded: boolean; roomId?: string; levelId?: string }
export type WalkGuide = { route: WalkWaypoint[]; index: number; speed: number }
export type WalkBody = { position: Point2D; vertical: WalkVerticalState; yaw: number; pitch: number; height: number }
export type WalkRouteEnd = 'arrived' | 'blocked' | 'cancelled'

/** A second press can reach the canvas before a pending pointer lock is
 * visible to script. Ignore that press without starting a drag or held input. */
export function captureWalkPointer(target: Pick<Element, 'setPointerCapture'>, id: number): boolean {
  try {
    target.setPointerCapture(id)
    return true
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'InvalidStateError' || error.name === 'NotFoundError')) return false
    throw error
  }
}

/** Integrate the acceleration ramp, including any time remaining at target speed.
 * The short, finite braking distance lets a visitor stop precisely in a doorway. */
export function walkStride(velocity: Point2D, target: Point2D, seconds: number, reducedMotion: boolean) {
  const dx = target[0] - velocity[0], dz = target[1] - velocity[1]
  const acceleration = target[0] || target[1] ? 10 : 24
  const duration = reducedMotion ? 0 : Math.hypot(dx, dz) / acceleration
  const ramp = Math.min(duration, seconds)
  const next: Point2D = ramp < duration
    ? [velocity[0] + dx * ramp / duration, velocity[1] + dz * ramp / duration] : target
  const displacement: Point2D = [
    next[0] * seconds + (velocity[0] - next[0]) * ramp / 2,
    next[1] * seconds + (velocity[1] - next[1]) * ramp / 2,
  ]
  return { velocity: next, displacement }
}

/** Smooth small floor transitions only. Keep the physics body and jumps exact.
 * Limit downward-step lag to less than the controller's 12 cm head clearance. */
export function walkCameraOffset(previous: number, feet: WalkVerticalState, seconds: number, reducedMotion: boolean) {
  if (reducedMotion || !feet.grounded || Math.abs(previous - feet.offset) < .001) return feet.offset
  return feet.offset + Math.max(-.14, Math.min(.08, (previous - feet.offset) * Math.exp(-18 * seconds)))
}

export function canResumeWalk(world: WalkWorld, pose: WalkPose): boolean {
  return pose.grounded && Number.isFinite(pose.yaw) && Number.isFinite(pose.pitch)
    && isGroundedWalkPosition(world, pose)
    && walkLevelAtPosition(world, [pose.x, pose.z], pose.feetOffset) === pose.levelId
}

export function restoreWalkBody(world: WalkWorld, spawn: WalkSpawn | null, height: number, pose?: WalkPose | null) {
  const resumed = !!pose && canResumeWalk(world, pose)
  const body: WalkBody | null = resumed
    ? { position: [pose.x, pose.z], yaw: pose.yaw, pitch: pose.pitch, height: pose.eyeHeight,
      vertical: { offset: pose.feetOffset, velocity: 0, grounded: true } }
    : spawn ? { position: [...spawn.position], yaw: spawn.yaw, pitch: spawn.pitch ?? 0, height: Math.min(height, WALK_EYE_HEIGHT),
      vertical: { offset: spawn.feetOffset ?? 0, velocity: 0, grounded: true } } : null
  return { body, relocated: !!(pose && !resumed && body) }
}

/** Use the rendered geometry for occlusion, including arbitrary user models.
 * Only real floor regions and tread tops can issue a navigation request. */
export function pickWalkFloor(camera: Camera, scene: Object3D, x: number, y: number, floorElevation: number): WalkDestination | null {
  const ray = new Raycaster()
  ray.setFromCamera(new Vector2(x, y), camera)
  if (ray.ray.direction.y >= 0) return null
  const hit = ray.intersectObjects(scene.children, true).find(({ object }) => {
    for (let node: Object3D | null = object; node; node = node.parent) {
      if (!node.visible || node.userData.ignoreFloorPick) return false
    }
    return true
  })
  if (!hit?.face || hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y < .95) return null
  for (let node: Object3D | null = hit.object; node; node = node.parent) {
    if (node.name === 'apartment-floor-regions' || node.name === 'estimated-traversable-stairs') {
      return { point: [hit.point.x, hit.point.z], feetOffset: hit.point.y - floorElevation }
    }
  }
  return null
}

/** Stop on a changed obstacle instead of sliding off the planned segment. Use
 * the same swept collision and step rules as free walking for every segment. */
export function advanceWalkGuide(world: WalkWorld, body: WalkBody, guide: WalkGuide, seconds: number, reducedMotion: boolean): WalkRouteEnd | undefined {
  const target = guide.route[guide.index]
  if (!target) return 'arrived'
  const dx = target.x - body.position[0], dz = target.z - body.position[1]
  const distance = Math.hypot(dx, dz)
  const angle = Math.atan2(-dx, -dz) - body.yaw
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  if (!reducedMotion && distance > .0001) {
    const rotation = Math.min(2.4 * seconds, Math.abs(turn) * (1 - Math.exp(-7 * seconds)))
    const yaw = body.yaw + Math.sign(turn) * rotation
    body.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    body.pitch += (-.12 - body.pitch) * (1 - Math.exp(-4 * seconds))
  }
  // Take time to face sharp bends. Keep the exact path underfoot even when
  // turning more slowly than the guide, and ease to a halt at the last point.
  const final = guide.index === guide.route.length - 1
  const speed = 1.55 * (reducedMotion ? 1 : Math.max(0, Math.cos(turn)))
  const targetSpeed = final ? Math.min(speed, Math.sqrt(7 * distance)) : speed
  const stride = walkStride([guide.speed, 0], [targetSpeed, 0], seconds, reducedMotion)
  guide.speed = stride.velocity[0]
  const step = Math.min(distance, stride.displacement[0])
  if (step > 1e-7) {
    const move = moveWalkBody(world, body.position, [dx * step / distance, dz * step / distance], body.height, body.vertical)
    const remaining = Math.hypot(target.x - move.position[0], target.z - move.position[1])
    if (!move.vertical.grounded || remaining > distance - step + 1e-6) return 'blocked'
    body.position = move.position
    body.vertical = move.vertical
  }
  if (distance - step <= .0001) {
    if (Math.abs(body.vertical.offset - target.feetOffset) > .02) return 'blocked'
    guide.index++
    if (final) return 'arrived'
  }
}
