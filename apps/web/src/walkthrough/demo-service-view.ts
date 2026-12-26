import type { Fixture } from '@t3-designer/scene-schema'
import { showerLanding } from '../lib/fixture-sizing.ts'
import { showerStep } from '../data/demo-preview.ts'
import { isWalkPositionFree, type WalkSpawn, type WalkWorld } from './navigation.ts'

// The window view can start beside the fridge and the bathroom centroid
// faces back into the hall. Show the fixtures from just inside the opening.
export function demoServiceView(world: WalkWorld, id: string, eyeHeight: number, privateHome = false): WalkSpawn | undefined {
  if (privateHome && (id === 'wc' || id === 'entrance')) {
    const door = world.doors.find(item => item.id === (id === 'wc' ? 'wc-entry' : 'main-entry'))
    if (!door) return
    const [x, z] = door.center
    const position: WalkSpawn['position'] = id === 'wc' ? [x, z + .03] : [x + 1.06, z]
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
  const west = tray.position[0] - .40
  const threshold: WalkWorld['blockers'][number] = {
    center: [(west + landing.east) / 2, tray.position[2]],
    halfWidth: (landing.east - west) / 2, halfDepth: .40,
    cos: 1, sin: 0, bottom: tray.position[1], top: landing.top, threshold: true,
  }
  return { ...world, staticBlockers: [...world.staticBlockers, threshold], blockers: [...world.blockers, threshold] }
}
