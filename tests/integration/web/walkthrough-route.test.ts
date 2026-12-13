import assert from 'node:assert/strict'
import test from 'node:test'
import type { Point2D, ProjectSnapshot } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { buildWalkWorld, findWalkSpawn, moveWalkBody, roomAtPosition, stepWalkVertical, withWalkDoorStates, type WalkFoundationContext, type WalkWorld } from '../../../apps/web/src/walkthrough/navigation.ts'
import { planWalkRoute, type WalkWaypoint } from '../../../apps/web/src/walkthrough/route.ts'

const rectangle = (x1: number, z1: number, x2: number, z2: number): Point2D[] => [[x1, z1], [x2, z1], [x2, z2], [x1, z2]]
const start = (x: number, z: number, feetOffset = 0) => ({ x, z, feetOffset, eyeHeight: 1.65 })
const evidence = { confidence: 'inferred' as const, note: 'Synthetic geometry for routing tests.' }
const baseline = buildProjectSnapshot()

function scene(elevation = 0): ProjectSnapshot {
  const snapshot = structuredClone(baseline)
  snapshot.placement.position = [0, elevation, 0]
  snapshot.placement.rotationY = 0
  const perimeter = rectangle(0, 0, 8, 8)
  snapshot.apartment.perimeter = perimeter
  snapshot.geometry.floor = { polygon: perimeter, elevation: 0, thickness: .15 }
  snapshot.geometry.ceiling = { polygon: perimeter, elevation: 2.9, thickness: .15 }
  snapshot.apartment.rooms = [{ id: 'room', name: 'Room', polygon: perimeter, color: '#ffffff', reportedArea: 64 }]
  snapshot.apartment.walls = []
  snapshot.apartment.windows = []
  snapshot.apartment.doors = []
  snapshot.fixtures = []
  return snapshot
}

/** Replay every segment at a different stride than the planner's swept tests. */
function replay(world: WalkWorld, from: ReturnType<typeof start>, route: WalkWaypoint[] | null) {
  assert.ok(route?.length)
  let position: Point2D = [from.x, from.z]
  let vertical = { offset: from.feetOffset, velocity: 0, grounded: true }
  for (const target of route) {
    const steps = Math.ceil(Math.hypot(target.x - position[0], target.z - position[1]) / .024)
    const step: Point2D = [(target.x - position[0]) / steps, (target.z - position[1]) / steps]
    for (let frame = 0; frame < steps; frame++) {
      const movement = moveWalkBody(world, position, step, from.eyeHeight, vertical)
      position = movement.position
      vertical = stepWalkVertical(world, position, from.eyeHeight, movement.vertical, 1 / 60, false)
      assert.ok(vertical.grounded)
    }
    assert.ok(Math.hypot(position[0] - target.x, position[1] - target.z, vertical.offset - target.feetOffset) < 1e-5)
  }
  return route.at(-1)!
}

test('every demo room is reachable on foot from the entrance through the open passages', () => {
  const world = buildWalkWorld(baseline)
  const entrance = findWalkSpawn(world)!
  const from = start(...entrance.position)
  for (const room of world.rooms) {
    const route = planWalkRoute(world, from, { roomId: room.id })
    const last = replay(world, from, route)
    assert.equal(roomAtPosition(world, [last.x, last.z], last.feetOffset)?.id, room.id)
  }
})

test('off-grid routes keep the full clearance of a rotated cabinet across negative cell boundaries', () => {
  const snapshot = scene()
  snapshot.apartment.perimeter = rectangle(-4, -4, 4, 4)
  snapshot.assets[0].dimensions = [3.7, 1.8, .3]
  snapshot.fixtures = [{ ...baseline.fixtures[0], assetId: snapshot.assets[0].id, position: [-.85, 0, -.85], rotation: Math.PI / 4 }]
  const world = buildWalkWorld(snapshot)
  const from = start(-2.951, -.907), to = { point: [1.73, -.907] as Point2D }
  const route = planWalkRoute(world, from, to)
  assert.ok(route && route.length > 1)
  assert.equal(replay(world, from, route).x, to.point[0])
})

test('flat-floor movement keeps wall sliding and matches the general solver', () => {
  const snapshot = scene()
  snapshot.apartment.walls = [{ id: 'wall', from: [4, 0], to: [4, 8], height: 2.9, thickness: .1, estimated: true, kind: 'interior' }]
  const world = buildWalkWorld(snapshot)
  // A separate floor polygon takes the general surface path.
  const general = { ...world, floors: structuredClone(world.floors) }
  const grounded = { offset: 0, velocity: 0, grounded: true }
  for (const step of [[1, 1], [.2, -.3], [-3, 0], [1, 0]] as Point2D[]) {
    const result = moveWalkBody(world, [3.7, 4], step, 1.65, grounded)
    assert.deepEqual(result, moveWalkBody(general, [3.7, 4], step, 1.65, grounded))
    if (step[1] === 1) assert.ok(result.position[0] < 3.76 && result.position[1] > 4.99)
  }
})

test('opening a panel changes reachability and a moved cabinet can block it again', () => {
  const snapshot = scene()
  snapshot.apartment.walls = [{ id: 'wall', from: [4, 0], to: [4, 8], height: 2.9, thickness: .1, estimated: true, kind: 'interior' }]
  snapshot.apartment.doors = [{ id: 'panel', wallId: 'wall', offset: 2, width: 1, height: 2.1, hinge: 'start', opensToward: 1, estimated: true, locationConfidence: 'schematic' }]
  const closed = buildWalkWorld(snapshot, { panel: 0 })
  const from = start(2, 5), to = { point: [6, 5] as Point2D }
  assert.equal(planWalkRoute(closed, from, to), null)
  const open = withWalkDoorStates(closed, { panel: 1 })
  const route = planWalkRoute(open, from, to)
  assert.ok(route && route.length > 1)
  assert.equal(replay(open, from, route).x, 6)
  snapshot.assets[0].dimensions = [1.5, 1.8, .8]
  snapshot.fixtures = [{ ...baseline.fixtures[0], assetId: snapshot.assets[0].id, position: [4.6, 0, 2.5], rotation: Math.PI / 2 }]
  assert.equal(planWalkRoute(buildWalkWorld(snapshot), from, to), null)
  assert.deepEqual(planWalkRoute(open, from, to), route)
})

test('a concave destination can use a reachable spot when its preferred spawn is partitioned off', () => {
  const snapshot = scene()
  snapshot.apartment.rooms[0].polygon = [[3, 1], [7, 1], [7, 7], [5, 7], [5, 3], [3, 3]]
  snapshot.apartment.walls = [{ id: 'wall', from: [4, 0], to: [4, 8], height: 2.9, thickness: .1, estimated: true, kind: 'interior' }]
  const world = buildWalkWorld(snapshot)
  assert.ok(findWalkSpawn(world, 'room')!.position[0] > 4)
  const from = start(1, 4)
  const last = replay(world, from, planWalkRoute(world, from, { roomId: 'room' }))
  assert.ok(last.x >= 3 && last.x < 4 && last.z >= 1 && last.z <= 3)
})

test('floor voids cannot be crossed and invalid requests never move the camera', () => {
  const snapshot = scene()
  snapshot.apartment.floorOpenings = [{ id: 'void', polygon: rectangle(3, 0, 4, 8), evidence }]
  const world = buildWalkWorld(snapshot)
  const from = start(2, 4)
  assert.equal(planWalkRoute(world, from, { point: [5, 4] }), null)
  assert.equal(planWalkRoute(world, start(3.5, 4), { point: [3.5, 4] }), null, 'a stale location now over the opening is unsupported')
  assert.equal(planWalkRoute(world, from, { point: [Infinity, 4] }), null)
  assert.equal(planWalkRoute(world, from, { roomId: 'missing' }), null)
  assert.equal(planWalkRoute(world, { ...from, grounded: false }, { point: [1, 4] }), null)
  assert.deepEqual(planWalkRoute(world, from, { point: [2, 4] }), [])
})

test('an annex step changes the route elevation and a larger drop makes it unsafe', () => {
  const snapshot = scene()
  snapshot.apartment.floorRegions = [
    { id: 'main', polygon: rectangle(0, 0, 4, 8), floorElevation: 0, ceilingElevation: 2.9, evidence },
    { id: 'annex', polygon: rectangle(4, 0, 8, 8), floorElevation: -.127, ceilingElevation: 2.35, evidence },
  ]
  const world = buildWalkWorld(snapshot)
  const from = start(2, 4, .127), to = { point: [6, 4] as Point2D }
  const last = replay(world, from, planWalkRoute(world, from, to))
  assert.equal(last.feetOffset, 0)
  snapshot.apartment.floorRegions[1].floorElevation = -.6
  assert.equal(planWalkRoute(buildWalkWorld(snapshot), start(2, 4, .6), to), null)
})

test('stacked floors require the modelled flights, landing and ceiling cutout', () => {
  const lower = scene(), upper = scene(3.1)
  const polygon: Point2D[] = [[3.25, 1.35], [7.2, 1.35], [7.2, 4.05], [4, 4.05], [4, 2.65], [3.25, 2.65]]
  lower.apartment.ceilingOpenings = [{ id: 'lower-hole', polygon, evidence }]
  upper.apartment.floorOpenings = [{ id: 'upper-hole', polygon, evidence }]
  const context: WalkFoundationContext = {
    activeLevelId: 'lower',
    levels: [{ id: 'lower', name: 'Lower', elevation: 0, scene: lower }, { id: 'upper', name: 'Upper', elevation: 3.1, scene: upper }],
    connections: [{ kind: 'stairs', fromLevelId: 'lower', toLevelId: 'upper', notes: 'U stair', geometry: {
      width: 1, evidence, flights: [{ from: [2, 0, 2], to: [6, 2, 2], steps: 12 }, { from: [6, 2, 3.4], to: [4, 3.1, 3.4], steps: 6 }],
      landings: [{ polygon: rectangle(6, 1.5, 7, 3.9), elevation: 2 }],
    } }],
  }
  const world = buildWalkWorld(lower, undefined, context)
  const from = start(1.7, 2), to = { point: [1.7, 2] as Point2D, levelId: 'upper' }
  const up = replay(world, from, planWalkRoute(world, from, to))
  assert.equal(up.levelId, 'upper')
  assert.equal(up.feetOffset, 3.1)
  const top = start(up.x, up.z, up.feetOffset)
  const down = replay(world, top, planWalkRoute(world, top, { roomId: 'lower:room' }))
  assert.equal(down.feetOffset, 0)
  const mid = replay(world, from, planWalkRoute(world, from, { point: [4, 2], feetOffset: 1.13 }))
  assert.ok(Math.abs(mid.feetOffset - 1) < 1e-6)
  lower.apartment.ceilingOpenings = []
  assert.equal(planWalkRoute(buildWalkWorld(lower, undefined, context), from, to), null)
})
