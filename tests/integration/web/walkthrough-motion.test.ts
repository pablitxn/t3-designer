import assert from 'node:assert/strict'
import test from 'node:test'
import type { Point2D } from '@t3-designer/scene-schema'
import { BoxGeometry, Group, Mesh, PerspectiveCamera, PlaneGeometry, Scene } from 'three'
import { isWalkPositionFree, stepWalkVertical, type WalkWorld } from '../../../apps/web/src/walkthrough/navigation.ts'
import { advanceWalkGuide, canResumeWalk, captureWalkPointer, pickWalkFloor, restoreWalkBody, walkCameraOffset, walkStride,
  type WalkBody, type WalkGuide, type WalkPose } from '../../../apps/web/src/walkthrough/walk-motion.ts'

test('a pending mouse lock or expired touch skips capture without blocking the next press', () => {
  const captured: number[] = []
  const target = { setPointerCapture(id: number) {
    if (id === 1) throw new DOMException('Lock pending', 'InvalidStateError')
    if (id === 2) throw new DOMException('Touch ended', 'NotFoundError')
    captured.push(id)
  } }
  assert.equal(captureWalkPointer(target, 1), false)
  assert.equal(captureWalkPointer(target, 2), false)
  assert.equal(captureWalkPointer(target, 3), true)
  assert.deepEqual(captured, [3])
  assert.throws(() => captureWalkPointer({ setPointerCapture() { throw new Error('Unexpected') } }, 4), /Unexpected/)
})

const floor: Point2D[] = [[0, 0], [8, 0], [8, 8], [0, 8]]
function room(): WalkWorld {
  return { floorElevation: 0, ceilingElevation: 2.8, perimeter: floor, floors: [{ polygon: floor, holes: [], elevation: 0, thickness: .15 }],
    blockers: [], staticBlockers: [], doors: [], rooms: [] }
}
const obstacle = { center: [4, 4] as Point2D, halfWidth: .35, halfDepth: 1.2, cos: 1, sin: 0, bottom: 0, top: .7 }

test('a short walk with acceleration and braking covers the same distance at 20, 60 or 144 fps', () => {
  function simulate(fps: number) {
    let velocity: Point2D = [0, 0]
    let distance = 0
    for (let frame = 0; frame < 2 * fps; frame++) {
      const stride = walkStride(velocity, frame < fps ? [1.45, 0] : [0, 0], 1 / fps, false)
      velocity = stride.velocity
      distance += stride.displacement[0]
    }
    assert.deepEqual(velocity, [0, 0])
    return distance
  }
  assert.ok(Math.abs(simulate(20) - simulate(60)) < 1e-8)
  assert.ok(Math.abs(simulate(60) - simulate(144)) < 1e-8)
  assert.ok(simulate(60) > 1.35 && simulate(60) < 1.45)
  assert.deepEqual(walkStride([1.45, 0], [0, 0], .01, true).displacement, [0, 0])
})

test('camera step smoothing stays within head clearance and leaves ballistic jumps alone', () => {
  const feet = { offset: .1, grounded: true, velocity: 0 }
  const eased = walkCameraOffset(.3, feet, 1 / 60, false)
  assert.ok(eased > .1 && eased <= .18)
  assert.ok(walkCameraOffset(eased, feet, 1 / 60, false) < eased)
  assert.equal(walkCameraOffset(0, { ...feet, grounded: false }, 1 / 60, false), feet.offset)
  assert.equal(walkCameraOffset(0, feet, 1 / 60, true), feet.offset)
})

test('only supported visits survive new furniture, slab openings and changes to floor identity', () => {
  const world = room()
  const pose: WalkPose = { x: 4, z: 4, yaw: .8, pitch: -.11, feetOffset: 0, eyeHeight: 1.65, grounded: true }
  const spawn = { position: [2, 2] as Point2D, yaw: -1, pitch: -.15 }
  const visit = restoreWalkBody(world, spawn, 1.65, pose)
  assert.ok(visit.body && !visit.relocated)
  assert.deepEqual(visit.body.position, [pose.x, pose.z])
  assert.equal(visit.body.yaw, pose.yaw)
  assert.equal(visit.body.pitch, pose.pitch)
  const blocked = restoreWalkBody({ ...world, blockers: [obstacle] }, spawn, 1.65, pose)
  assert.ok(blocked.body && blocked.relocated)
  assert.deepEqual(blocked.body.position, spawn.position)
  assert.equal(blocked.body.pitch, spawn.pitch)
  assert.deepEqual(restoreWalkBody(world, spawn, 1.65), { body: blocked.body, relocated: false })
  assert.equal(restoreWalkBody({ ...world, blockers: [obstacle] }, null, 1.65, pose).body, null)
  assert.ok(canResumeWalk(world, pose))
  assert.equal(canResumeWalk(world, { ...pose, grounded: false }), false)
  assert.equal(canResumeWalk(world, { ...pose, levelId: 'old-floor' }), false)
  assert.equal(canResumeWalk({ ...world, blockers: [obstacle] }, pose), false)
  assert.equal(canResumeWalk(world, { ...pose, feetOffset: .3 }), false)
  world.floors![0].holes.push([[3, 3], [5, 3], [5, 5], [3, 5]])
  assert.equal(canResumeWalk(world, pose), false)
})

test('a tap picks the visible top of the right floor and cannot reach through furniture', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(65, 1, .04, 100)
  camera.position.set(1, 3.65, 2)
  camera.lookAt(1, 2, 0)
  camera.updateMatrixWorld()
  const group = new Group()
  group.name = 'apartment-floor-regions'
  const slab = new Mesh(new PlaneGeometry(10, 10))
  slab.rotation.x = -Math.PI / 2
  slab.position.y = 2
  group.add(slab)
  scene.add(group)
  scene.updateMatrixWorld()
  const tap = pickWalkFloor(camera, scene, 0, 0, -1)
  assert.ok(tap && 'point' in tap)
  assert.ok(Math.abs(tap.point[0] - 1) < 1e-7 && Math.abs(tap.point[1]) < 1e-7)
  assert.ok(Math.abs(tap.feetOffset! - 3) < 1e-7)
  const chair = new Mesh(new BoxGeometry(1, 1.2, 1))
  chair.position.set(1, 2.6, .75)
  scene.add(chair)
  scene.updateMatrixWorld()
  assert.equal(pickWalkFloor(camera, scene, 0, 0, -1), null)
  chair.visible = false
  assert.deepEqual(pickWalkFloor(camera, scene, 0, 0, -1), tap)
})

test('guided walking stays on the swept path, turns smoothly, respects reduced motion and stops on new obstacles', () => {
  function visit(blocked: boolean, reduced: boolean) {
    const world = room()
    world.blockers = [obstacle]
    const body: WalkBody = { position: [1, 4], yaw: 2.9, pitch: 0, height: 1.65, vertical: { offset: 0, velocity: 0, grounded: true } }
    const route = [{ x: 2, z: 2, feetOffset: 0 }, { x: 6, z: 2, feetOffset: 0 }, { x: 7, z: 4, feetOffset: 0 }]
    const guide: WalkGuide = { route: blocked ? [route[2]] : route, index: 0, speed: 0 }
    for (let frame = 0; frame < 1200; frame++) {
      const start = body.position, yaw = body.yaw
      const result = advanceWalkGuide(world, body, guide, 1 / 60, reduced)
      body.vertical = stepWalkVertical(world, body.position, body.height, body.vertical, 1 / 60, false)
      assert.ok(isWalkPositionFree(world, body.position))
      assert.ok(Math.hypot(body.position[0] - start[0], body.position[1] - start[1]) <= 1.56 / 60)
      const angle = body.yaw - yaw
      assert.ok(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < .041)
      if (reduced) assert.equal(body.yaw, 2.9)
      if (result) {
        assert.equal(result, blocked ? 'blocked' : 'arrived')
        if (blocked) assert.ok(body.position[0] < 3.5)
        else assert.ok(Math.hypot(body.position[0] - 7, body.position[1] - 4) < .001)
        return
      }
    }
    assert.fail('Guide must terminate')
  }
  visit(false, false)
  visit(false, true)
  visit(true, false)
})

test('a very short turn behind the camera cannot leave the guide stalled', () => {
  const world = room()
  const guide: WalkGuide = { route: [{ x: 2, z: 2.0005, feetOffset: 0 }], index: 0, speed: 0 }
  const body: WalkBody = { position: [2, 2], yaw: 0, pitch: 0, height: 1.65, vertical: { offset: 0, velocity: 0, grounded: true } }
  for (let frame = 0; frame < 180; frame++) {
    if (advanceWalkGuide(world, body, guide, 1 / 60, false) === 'arrived') return
  }
  assert.fail('Guide must terminate')
})
