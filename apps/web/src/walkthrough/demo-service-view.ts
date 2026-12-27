import type { Fixture, ProjectSnapshot } from '@t3-designer/scene-schema'
import { fixtureBounds, showerLanding } from '../lib/fixture-sizing.ts'
import { wardrobeSlot } from '../lib/wardrobe-slot.ts'
import { showerStep } from '../data/demo-preview.ts'
import { isWalkPositionFree, type WalkSpawn, type WalkWorld } from './navigation.ts'

/** Match both sides of a comparison to the same installed feature. Search
 * the free aisle first, retaining the regular room view as a fallback. */
export function renovationView(world: WalkWorld, id: string, snapshot: ProjectSnapshot, height: number, portrait = false): WalkSpawn | undefined {
  if (snapshot.apartment.id !== 't3-visit') return
  if (id === 'bathroom') {
    const mirror = snapshot.fixtures.find(item => item.id === 'b-mirror' && item.assetId === 'wall-mirror')
    if (!mirror) return
    const [x, , z] = mirror.position
    for (const [dx, dz] of [[1.12, .36], [1.01, .07], [.96, -.23]]) {
      const position: WalkSpawn['position'] = [x + dx, z + dz]
      if (isWalkPositionFree(world, position, height)) return { position, yaw: Math.atan2(dx, dz), pitch: -.33 }
    }
  }
  if (id === 'kitchen') {
    const view = demoServiceView(world, id, height, true)
    if (view) return { ...view, pitch: -.39 }
  }
  const slot = id === 'bedroom-1' && wardrobeSlot(snapshot.apartment)
  if (!slot) return
  for (const [dx, dz] of [[1.57, 1.06], [1.78, .83], [.39, .31]]) {
    const position: WalkSpawn['position'] = [slot.east + dx, slot.south - dz]
    // Include the arch in a narrow field of view, toward the entrance.
    const target = portrait ? slot.nicheWidth + .04 : slot.width * .39
    if (isWalkPositionFree(world, position, height)) return { position, yaw: Math.atan2(dx, target - dz), pitch: -.05 }
  }
}

// The window view can start beside the fridge and the bathroom centroid
// faces back into the hall. Show the fixtures from just inside the opening.
export function demoServiceView(world: WalkWorld, id: string, eyeHeight: number, privateHome = false, visit = false): WalkSpawn | undefined {
  // The shelves fill two sides of the cupboard. From its centre the best
  // open line of sight faces out of the doorway and hides both racks.
  if (visit && id === 'closet') {
    const opening = world.doors.find(door => door.id === 'closet-entry')
    if (!opening) return
    const [x, z] = opening.center
    const position: WalkSpawn['position'] = [x - .83, z]
    if (isWalkPositionFree(world, position, eyeHeight)) return { position, yaw: -Math.PI / 2, pitch: -.23 }
    return
  }
  if (privateHome && (id === 'wc' || id === 'entrance')) {
    const door = world.doors.find(item => item.id === (id === 'wc' ? 'wc-entry' : 'main-entry'))
    if (!door) return
    const [x, z] = door.center
    const facingWC = id === 'entrance' && world.doors.some(item => item.id === 'wc-entry' && Math.abs(item.center[0] - x) < .2)
    const position: WalkSpawn['position'] = id === 'wc' ? [x, z + .03] : facingWC ? [x + .19, z + .57] : [x + 1.06, z]
    if (!isWalkPositionFree(world, position, eyeHeight)) return
    return { position, yaw: id === 'wc' ? Math.PI : -Math.PI / 2, pitch: id === 'wc' ? -.84 : -.12 }
  }
  if (id !== 'kitchen' && id !== 'bathroom') return
  const kitchen = id === 'kitchen'
  const door = world.doors.find(item => item.id === (kitchen ? 'kitchen-passage' : 'bathroom-entry'))
  if (!door) return
  const [x, z] = door.center
  // Follow the sightline in P02 from the doorway along the right-hand counter.
  const position: WalkSpawn['position'] = kitchen ? [x - .06, z - .17] : [x + (privateHome ? .06 : .18), z + .02]
  // Furniture can be moved into the doorway. Fall back to the regular search.
  if (!isWalkPositionFree(world, position, eyeHeight)) return
  return { position, yaw: kitchen ? Math.PI / 2 + .19 : Math.PI - .55, pitch: kitchen ? -.21 : -.41 }
}

// The step meets the tray rim. Treat both as one walkable threshold so
// approaching the shower raises the eye by the same height as the model.
export function withShowerStep(world: WalkWorld, fixtures: Fixture[]): WalkWorld {
  const tray = fixtures.find(f => f.id === 'b-shower')
  if (!tray) return world
  const landing = showerLanding(fixtures) ?? showerStep
  const bounds = tray.dimensions && fixtureBounds(tray, tray.dimensions)
  const west = bounds?.west ?? tray.position[0] - .40
  const threshold: WalkWorld['blockers'][number] = {
    center: [(west + landing.east) / 2, tray.position[2]],
    halfWidth: (landing.east - west) / 2, halfDepth: bounds ? (bounds.south - bounds.north) / 2 : .40,
    cos: 1, sin: 0, bottom: tray.position[1], top: landing.top, threshold: true,
  }
  return { ...world, staticBlockers: [...world.staticBlockers, threshold], blockers: [...world.blockers, threshold] }
}
