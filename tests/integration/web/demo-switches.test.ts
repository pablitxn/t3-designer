import assert from 'node:assert/strict'
import test from 'node:test'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { previewScene } from '../../../apps/web/src/lib/preview-scene.ts'
import { demoSwitches, pendant } from '../../../apps/web/src/lib/demo-lamp-placement.ts'
import { aimsAtDemoSwitch, withDemoPendant } from '../../../apps/web/src/walkthrough/demo-switches.ts'
import { buildWalkWorld, findWalkSpawn, isWalkPositionFree, withWalkDoorStates } from '../../../apps/web/src/walkthrough/navigation.ts'
import { planWalkRoute } from '../../../apps/web/src/walkthrough/route.ts'

const reference = buildProjectSnapshot()
const baseline = buildWalkWorld(previewScene(reference, reference.fixtures))
const world = withDemoPendant(baseline)
const stand = { eyeHeight: 1.65, feetOffset: 0 }

test('each wall switch is usable from the living room and cannot be reached through objects or from behind', () => {
  for (const { x, y, z, yaw } of demoSwitches) {
    const look = (r: number) => ({
      ...stand, x: x + Math.sin(yaw) * r, z: z + Math.cos(yaw) * r,
      yaw: r < 0 ? yaw + Math.PI : yaw, pitch: Math.atan2(y - stand.eyeHeight, Math.abs(r)),
    })
    const visitor = look(.82)
    assert.ok(isWalkPositionFree(world, [visitor.x, visitor.z]))
    assert.ok(aimsAtDemoSwitch(world, visitor))
    assert.ok(!aimsAtDemoSwitch(world, look(-.82)))
    assert.ok(!aimsAtDemoSwitch(world, look(2.1)))
    assert.ok(!aimsAtDemoSwitch(world, { ...visitor, pitch: 0 }))
    const obstruction = { center: [(x + visitor.x) / 2, (z + visitor.z) / 2] as [number, number],
      halfWidth: .12, halfDepth: .12, bottom: 0, top: 2, cos: 1, sin: 0 }
    assert.ok(!aimsAtDemoSwitch({ ...world, blockers: [...world.blockers, obstruction] }, visitor))
  }
})

test('looking up at the visible pendant operates the same light as the wall switches', () => {
  const pose = { ...stand, x: pendant.x, z: pendant.z + 1, yaw: 0, pitch: Math.atan2(pendant.ceiling - pendant.drop - stand.eyeHeight, 1) }
  assert.ok(aimsAtDemoSwitch(world, pose))
  const wall = { center: [pendant.x, pendant.z + .55] as [number, number], halfWidth: .8, halfDepth: .05, bottom: 0, top: 3, cos: 1, sin: 0 }
  assert.ok(!aimsAtDemoSwitch({ ...world, blockers: [...world.blockers, wall] }, pose))
})

test('the pendant clears walking height and blocks jumping into the shade even after opening doors', () => {
  assert.equal(world.staticBlockers.length, baseline.staticBlockers.length + 1)
  const updated = withWalkDoorStates(world, {})
  const position: [number, number] = [pendant.x, pendant.z]
  assert.ok(isWalkPositionFree(updated, position, 1.95))
  assert.ok(isWalkPositionFree(baseline, position, 1.65, .40))
  assert.ok(!isWalkPositionFree(updated, position, 1.65, .40))
  const [x, z] = findWalkSpawn(updated)!.position
  for (const room of updated.rooms) assert.ok(planWalkRoute(updated, { ...stand, x, z }, { roomId: room.id }), room.id)
})
