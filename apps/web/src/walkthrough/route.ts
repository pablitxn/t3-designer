import { pointInEditorPolygon, type Point2D } from '@t3-designer/scene-schema'
import { findWalkSpawn, isWalkPositionFree, moveWalkBody, stepWalkVertical, WALK_RADIUS, walkLevelAtPosition, type WalkWorld } from './navigation.ts'

export type WalkWaypoint = { x: number; z: number; feetOffset: number; levelId?: string }
/** Map picks identify a floor. A 3D pick can instead supply its hit height
 * relative to the world floor, including a stair tread between storeys. */
export type WalkDestination = { roomId: string } | { point: Point2D; levelId?: string; feetOffset?: number }
type Start = WalkWaypoint & { eyeHeight: number; grounded?: boolean }
type Surface = NonNullable<WalkWorld['floors']>[number]
type Node = WalkWaypoint & { parent?: Node; cost: number; priority: number }

// Sample only the reachable part of the current design. Never rasterize a
// building-sized bounding box or keep a stale graph between door/layout edits.
const spacing = .12
const maxSegment = 4
const maxExpansions = 2400
const directions: Point2D[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/** Reuse nearby obstacles across the short grid steps that start in each
 * metre cell. Include the body radius and the step to a neighbour, even
 * when rounding an off-grid start. Long shortcuts use the full world. */
function gridWorlds(world: WalkWorld) {
  const cells = new Map<string, WalkWorld>()
  const margin = WALK_RADIUS + spacing * 2
  const bounds = world.blockers.map(({ center: [x, z], halfWidth, halfDepth, cos, sin }) => {
    const rx = Math.abs(cos) * halfWidth + Math.abs(sin) * halfDepth + margin
    const rz = Math.abs(sin) * halfWidth + Math.abs(cos) * halfDepth + margin
    return { left: x - rx, right: x + rx, top: z - rz, bottom: z + rz }
  })
  return (node: WalkWaypoint) => {
    const x = Math.floor(node.x), z = Math.floor(node.z)
    const key = x + ':' + z
    let cell = cells.get(key)
    if (!cell) {
      const blockers = world.blockers.filter((_, i) => {
        const box = bounds[i]
        return box.right >= x && box.left <= x + 1 && box.bottom >= z && box.top <= z + 1
      })
      cell = { ...world, blockers }
      cells.set(key, cell)
    }
    return cell
  }
}

function onFloor(floor: Surface, point: Point2D) {
  return pointInEditorPolygon(point, floor.polygon) && !floor.holes.some(hole => pointInEditorPolygon(point, hole))
}

/** A new opening can remove support without creating a blocker. At the lowest
 * level the gravity solver has a safety plane, so verify a modeled floor too. */
export function isGroundedWalkPosition(world: WalkWorld, { x, z, eyeHeight, feetOffset }: Start) {
  const point: Point2D = [x, z]
  if (!isWalkPositionFree(world, point, eyeHeight, feetOffset)) return false
  if (feetOffset === 0 && world.floors && !world.floors.some(floor =>
    floor.elevation === world.floorElevation && onFloor(floor, point))) return false
  return stepWalkVertical(world, point, eyeHeight, { offset: feetOffset, velocity: 0, grounded: true }, 0, false).grounded
}

/** A shortcut is valid only when actual grounded movement reaches the point.
 * Sliding along a wall, falling through a slab or taking a jump is not a path. */
function trace(world: WalkWorld, from: WalkWaypoint, x: number, z: number, eyeHeight: number): WalkWaypoint | null {
  const { position, vertical } = moveWalkBody(world, [from.x, from.z], [x - from.x, z - from.z], eyeHeight,
    { offset: from.feetOffset, velocity: 0, grounded: true }, 'trace')
  if (!vertical.grounded || Math.hypot(position[0] - x, position[1] - z) > 1e-6) return null
  return { x, z, feetOffset: vertical.offset }
}

function enqueue(frontier: Node[], node: Node) {
  let lo = 0, hi = frontier.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (frontier[mid].priority > node.priority) lo = mid + 1
    else hi = mid
  }
  frontier.splice(lo, 0, node)
}

/** Remove grid zigzags without cutting through corners or switching floors. */
function simplify(world: WalkWorld, end: Node, eyeHeight: number) {
  const path: Node[] = []
  for (let node: Node | undefined = end; node; node = node.parent) path.push(node)
  const route: WalkWaypoint[] = []
  for (let i = path.length - 1; i > 0;) {
    let next = i - 1
    // Limit shortcut probes to the body solver's maximum per-call distance.
    for (let j = Math.max(0, i - Math.floor(maxSegment / spacing)); j < next; j++) {
      const { x, z, feetOffset } = path[j]
      if (Math.hypot(x - path[i].x, z - path[i].z) > maxSegment) continue
      const result = trace(world, path[i], x, z, eyeHeight)
      if (result && Math.abs(result.feetOffset - feetOffset) < 1e-5) next = j
    }
    const { x, z, feetOffset } = path[next]
    route.push({ x, z, feetOffset, levelId: walkLevelAtPosition(world, [x, z], feetOffset) })
    i = next
  }
  return route
}

// Give a ramp heading towards the target storey priority over walking in
// circles directly underneath it. Movement still validates each flight.
function estimate(world: WalkWorld, node: WalkWaypoint, target: Point2D, offset: number) {
  const distance = Math.hypot(target[0] - node.x, target[1] - node.z)
  const rise = offset - node.feetOffset
  if (Math.abs(rise) < .22) return distance
  const feet = world.floorElevation + node.feetOffset
  let nearest = Infinity
  for (const ramp of world.ramps ?? []) {
    const [a, b] = rise > 0 ? [ramp.from, ramp.to] : [ramp.to, ramp.from]
    const fraction = (feet - a[1]) / (b[1] - a[1])
    if (!(fraction >= 0 && fraction < 1)) continue
    nearest = Math.min(nearest, Math.hypot(a[0] + (b[0] - a[0]) * fraction - node.x, a[2] + (b[2] - a[2]) * fraction - node.z))
  }
  return Number.isFinite(nearest) ? nearest + Math.abs(rise) * 2.5 + distance * .25 : distance
}

/** Bounded best-first search in the live collision frame. The route excludes the
 * source. A point is exact; a room can use another reachable standing spot
 * when furniture or an internal partition cuts off the preferred spawn. */
export function planWalkRoute(world: WalkWorld, start: Start, destination: WalkDestination): WalkWaypoint[] | null {
  const { eyeHeight } = start
  if (start.grounded === false || !isGroundedWalkPosition(world, start)) return null
  const room = 'roomId' in destination ? world.rooms.find(item => item.id === destination.roomId) : undefined
  const spawn = room && findWalkSpawn(world, room.id, eyeHeight)
  const target = 'point' in destination ? destination.point : spawn?.position
  if (!target || !target.every(Number.isFinite)) return null
  const offset = 'point' in destination ? destination.feetOffset : spawn?.feetOffset
  const levelId = 'point' in destination
    ? destination.levelId ?? (offset === undefined ? start.levelId : undefined)
    : room?.levelId
  const surfaces = world.floors?.filter(floor => !floor.landing && floor.levelId === levelId)
  const targetFloor = surfaces?.find(floor => onFloor(floor, target))
  if (!targetFloor && world.floors && (levelId !== undefined || offset === undefined)) return null
  const targetHeight = offset ?? (targetFloor ? targetFloor.elevation - world.floorElevation : start.feetOffset)
  if (!Number.isFinite(targetHeight)) return null
  // Picked treads sit slightly above the navigation ramp. A room target
  // instead has an exact modeled support height from findWalkSpawn.
  const matches = (node: WalkWaypoint) => Math.abs(node.feetOffset - targetHeight) <= (room ? .001 : .22)
    && (levelId === undefined || walkLevelAtPosition(world, [node.x, node.z], node.feetOffset) === levelId)
  // Stair treads and landings can report the same level as the room below.
  // A room arrival must be standing on its own floor, not just over its plan.
  const inRoom = (node: WalkWaypoint) => room && pointInEditorPolygon([node.x, node.z], room.polygon)
    && (!surfaces || surfaces.some(floor => Math.abs(floor.elevation - world.floorElevation - node.feetOffset) < .001
      && onFloor(floor, [node.x, node.z])))

  // Leave one centimeter around corners so replays at different frame rates
  // do not clip a tangent. Never inflate thresholds, the start or the goal.
  const padded = { ...world, blockers: world.blockers.map(blocker => blocker.threshold ? blocker : {
    ...blocker, halfWidth: blocker.halfWidth + .01, halfDepth: blocker.halfDepth + .01,
  }) }
  const planningWorld = isWalkPositionFree(padded, [start.x, start.z], eyeHeight, start.feetOffset)
    && isWalkPositionFree(padded, target, eyeHeight, targetHeight) ? padded : world
  const nearby = gridWorlds(planningWorld)
  const first: Node = { x: start.x, z: start.z, feetOffset: start.feetOffset, cost: 0, priority: 0 }
  const frontier = [first]
  // Include elevation so stacked rooms and stair landings can occupy the same XZ.
  const key = (column: number, row: number, feetOffset: number) => `${column}:${row}:${Math.round(feetOffset * 100)}`
  const seen = new Set([key(Math.round(first.x / spacing), Math.round(first.z / spacing), first.feetOffset)])
  let fallback: Node | undefined
  let remaining = maxExpansions
  while (frontier.length && remaining-- > 0) {
    const current = frontier.pop()!
    const distance = Math.hypot(target[0] - current.x, target[1] - current.z)
    if (distance < 1e-6 && matches(current)) return simplify(planningWorld, current, eyeHeight)
    if (distance <= (current === first ? maxSegment : spacing * 2)) {
      const arrival = trace(planningWorld, current, target[0], target[1], eyeHeight)
      if (arrival && matches(arrival)) return simplify(planningWorld, { ...current, ...arrival, parent: current }, eyeHeight)
    }
    if (inRoom(current)) {
      // Allow a short search farther inside before settling near the doorway.
      if (!fallback || distance < Math.hypot(target[0] - fallback.x, target[1] - fallback.z)) fallback = current
      remaining = Math.min(remaining, 80)
    }
    const localWorld = nearby(current)
    const column = Math.round(current.x / spacing), row = Math.round(current.z / spacing)
    for (const [dx, dz] of directions) {
      let id = key(column + dx, row + dz, current.feetOffset)
      if (seen.has(id)) continue
      const x = (column + dx) * spacing, z = (row + dz) * spacing
      const next = trace(localWorld, current, x, z, eyeHeight)
      if (!next) continue
      if (next.feetOffset !== current.feetOffset) {
        id = key(column + dx, row + dz, next.feetOffset)
        if (seen.has(id)) continue
      }
      seen.add(id)
      const cost = current.cost + Math.hypot(x - current.x, z - current.z)
      const priority = cost + 1.5 * estimate(world, next, target, targetHeight)
      enqueue(frontier, { ...next, parent: current, cost, priority })
    }
  }
  return fallback ? simplify(planningWorld, fallback, eyeHeight) : null
}
