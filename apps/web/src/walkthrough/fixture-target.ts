import { couchieDimensions, couchieModes, type CouchieMode } from '@t3-designer/asset-schema'
import { Raycaster, Vector3, type Intersection } from 'three'
import { blockersOverlap, overlapsFootprint, rayBlockerDistance, walkEntityId, type WalkBlocker, type WalkDoorPose, type WalkWorld } from './navigation.ts'
import type { Envelope, FixtureAction, FixtureRig, XYZ } from './fixture-rig.ts'

export type Rigs = ReadonlyMap<string, FixtureRig>
export type FixtureStates = ReadonlyMap<FixtureAction, boolean>

function targets(world: WalkWorld) {
  return world.floorFixtures?.length ? world.staticBlockers.concat(world.floorFixtures) : world.staticBlockers
}

function extension(base: WalkBlocker, rig: FixtureRig, envelope: Envelope): WalkBlocker {
  const [left, low, back, right, high, front] = envelope
  const sx = base.halfWidth * 2 / rig.size[0], sz = base.halfDepth * 2 / rig.size[2]
  const sy = (base.top - base.bottom) / rig.size[1]
  const x = (left + right) * sx / 2, z = (back + front) * sz / 2
  return { ...base, extension: true, resting: base,
    center: [base.center[0] + x * base.cos + z * base.sin, base.center[1] - x * base.sin + z * base.cos],
    halfWidth: (right - left) * sx / 2, halfDepth: (front - back) * sz / 2,
    bottom: base.bottom + low * sy, top: base.bottom + high * sy }
}

/** The indirect light field uses local coordinates for each floor. Move the
 * dark contact under a rearranged piece, without baking the animation sweep. */
export function fixtureContacts(rigs: Rigs, deployed: ReadonlySet<FixtureAction>, levelId?: string) {
  if (!deployed.size) return
  const moved = new Map<string, (base: WalkBlocker) => WalkBlocker>()
  for (const [id, rig] of rigs) {
    for (const action of rig.actions) {
      const area = action.deployed
      if (area && deployed.has(action)) moved.set(id, base => extension(base, rig, area))
    }
  }
  if (!moved.size) return
  return (base: WalkBlocker) => {
    const id = base.fixtureId
    if (!id) return base
    return moved.get(levelId ? walkEntityId(levelId, id) : id)?.(base) ?? base
  }
}

// Each step changes just one mechanism. Keep the saved model's back edge
// fixed even when the visitor starts with a bed instead of the sofa.
function couchieStep(rig: FixtureRig, states: FixtureStates) {
  const couch = rig.couchie
  if (!couch) return
  const spread = couch.spread !== !!states.get(couch.pads)
  const bare = couch.bare !== !!states.get(couch.backs)
  const mode: CouchieMode = bare ? spread ? 'double' : 'single' : spread ? 'lounge' : 'sofa'
  const nextMode = couchieModes[(couchieModes.indexOf(mode) + 1) % couchieModes.length]
  const [, height, depth] = couchieDimensions[mode], [, nextHeight, nextDepth] = couchieDimensions[nextMode]
  const back = -rig.size[2] / 2
  // Only test the added space. Removing the cushions needs no clearance.
  let space: Envelope | undefined
  if (nextDepth > depth) space = [-1, 0, back + depth, 1, nextHeight, back + nextDepth]
  else if (nextHeight > height) space = [-1, height, back, 1, nextHeight, back + nextDepth]
  return { mode, nextMode, space, action: nextDepth === depth ? couch.backs : couch.pads, height, depth, back }
}

/** Reserve the moving volume until the last frame of a closing animation.
 * Keep the original world for spawning, and include extensions in door queries. */
export function withFixtureStates(world: WalkWorld, rigs: Rigs, states: FixtureStates, deployed?: ReadonlySet<FixtureAction>) {
  const additions: WalkBlocker[] = []
  const moved = new Set<WalkBlocker>()
  for (const base of targets(world)) {
    const rig = base.fixtureId && rigs.get(base.fixtureId)
    if (!rig) continue
    if (rig.couchie) {
      const { pads, backs } = rig.couchie
      if (!states.has(pads) && !states.has(backs)) continue
      const { depth, height, back } = couchieStep(rig, states)!
      const inMotion = (action: FixtureAction) => states.has(action) && !deployed?.has(action)
      const reservedDepth = inMotion(pads) ? 2 : depth
      const reservedHeight = inMotion(pads) || inMotion(backs) ? .72 : height
      moved.add(base)
      additions.push(extension(base, rig, [-1, 0, back, 1, reservedHeight, back + reservedDepth]))
      continue
    }
    for (const action of rig.actions) {
      if (action.deployed && states.get(action) && deployed?.has(action)) {
        moved.add(base)
        additions.push(extension(base, rig, action.deployed))
      } else if (action.extension && states.has(action)) additions.push(extension(base, rig, action.extension))
    }
  }
  const update = (items: WalkBlocker[]) => items.filter(box => !moved.has(box)).concat(additions)
  return additions.length ? { ...world, staticBlockers: update(world.staticBlockers), blockers: update(world.blockers) } : world
}

export function findFixtureTarget(world: WalkWorld, rigs: Rigs, states: FixtureStates, pose: WalkDoorPose & { levelId?: string }, retainedCouchie?: string) {
  const { yaw, pitch, x, z, eyeHeight, feetOffset } = pose
  if (![yaw, pitch, x, z, eyeHeight, feetOffset].every(Number.isFinite)) return null
  const origin: XYZ = [x, world.floorElevation + feetOffset + eyeHeight, z]
  const direction: XYZ = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
  const ray = new Raycaster(new Vector3(...origin), new Vector3(...direction), .04, 2.25)
  let target = null
  const tested = new Set<string>()
  const candidates = targets(world)
  for (const box of candidates) {
    const id = box.fixtureId
    if (!id || tested.has(id) || (pose.levelId && !id.startsWith(pose.levelId + ':'))) continue
    const rig = rigs.get(id)
    if (!rig) continue
    const step = couchieStep(rig, states)
    let action = step?.action
    if (retainedCouchie) {
      // The visitor has not moved. A removed cushion may no longer cover
      // the crosshair, but the next step must still check the room anew.
      if (id !== retainedCouchie || !step) continue
      tested.add(id)
    } else {
      // Reject distant objects before raycasting any triangles. Bedding, knobs
      // and handles can extend past the catalog dimensions.
      const extra = rig.model.userData.t3Bedding ? .36 : .12
      const bounds = rig.aimHeight ? { ...box, top: box.bottom + rig.aimHeight * (box.top - box.bottom) / rig.size[1] } : box
      if (rayBlockerDistance(origin, direction, bounds, ray.far, extra) === null) continue
      tested.add(id)
      const root = rig.model.parent ?? rig.model
      root.updateWorldMatrix(true, true)
      const hits: Intersection[] = []
      root.traverseVisible(node => node.raycast(ray, hits))
      const hit = hits.sort((a, b) => a.distance - b.distance)[0]
      if (!hit || hit.distance >= ray.far) continue
      if (world.blockers.some(other => other.fixtureId !== id && (!other.fixtureId || !rigs.has(other.fixtureId))
        && rayBlockerDistance(origin, direction, other, hit.distance - .005) !== null)) continue
      action ??= rig.pick(hit.object, rig.model.worldToLocal(hit.point))
      if (action) ray.far = hit.distance
    }
    if (!action) continue
    const base = box.resting ?? box
    const obstruction = (candidate: FixtureAction) => {
      const closing = states.get(candidate)
      const envelope = step ? step.space : closing ? candidate.returnSpace : candidate.extension
      if (!envelope) return null
      const space = extension(base, rig, envelope)
      if (space.top > origin[1] - eyeHeight && space.bottom < origin[1] + .12 && overlapsFootprint(space, [x, z])) return 'visitor' as const
      // Some chairs start tucked under a table. Only newly moved objects
      // or a newly opened door can prevent a return to the saved position.
      const obstacle = world.blockers.find(other => other.fixtureId !== id && (step || !closing || other.doorId || other.extension)
        && blockersOverlap(space, other, -.002))
      if (!obstacle) return null
      if (obstacle.fixtureId && (step ? step.nextMode === 'lounge' : candidate.kind === 'spread') &&
        rigs.get(obstacle.fixtureId)?.actions.some(a => a.kind === 'moveTable' || a.kind === 'separate')) return 'table' as const
      return 'obstacle' as const
    }
    if (action.kind === 'stool' && rig.actions.length > 1) {
      action = rig.actions.find(item => states.has(item)) ?? rig.actions.find(item => !obstruction(item)) ?? action
    }
    const open = states.get(action) ?? false
    const blocked = obstruction(action)
    target = { id, action, open, blocked, mode: step?.mode, nextMode: step?.nextMode, size: [base.halfWidth * 2, base.top - base.bottom, base.halfDepth * 2] as XYZ }
  }
  return target
}
