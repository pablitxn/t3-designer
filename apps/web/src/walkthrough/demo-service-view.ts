import type { Fixture } from '@t3-designer/scene-schema'
import { showerStep } from '../data/demo-preview.ts'
import { isWalkPositionFree, type WalkSpawn, type WalkWorld } from './navigation.ts'

// The window view can start beside the fridge and the bathroom centroid
// faces back into the hall. Show the fixtures from just inside the opening.
export function demoServiceView(world: WalkWorld, id: string, eyeHeight: number): WalkSpawn | undefined {
  if (id !== 'kitchen' && id !== 'bathroom') return
  const kitchen = id === 'kitchen'
  const door = world.doors.find(item => item.id === (kitchen ? 'kitchen-passage' : 'bathroom-entry'))
  if (!door) return
  const [x, z] = door.center
  // Follow the sightline in P02 from the doorway along the right-hand counter.
  const position: WalkSpawn['position'] = kitchen ? [x - .06, z - .17] : [x + .18, z + .02]
  // Furniture can be moved into the doorway. Fall back to the regular search.
  if (!isWalkPositionFree(world, position, eyeHeight)) return
  return { position, yaw: kitchen ? Math.PI / 2 + .19 : Math.PI - .55, pitch: kitchen ? -.21 : -.41 }
}

// The step meets the tray rim. Treat both as one walkable threshold so
// approaching the shower raises the eye by the same height as the model.
export function withShowerStep(world: WalkWorld, fixtures: Fixture[]): WalkWorld {
  const tray = fixtures.find(f => f.id === 'b-shower')
  if (!tray) return world
  const west = tray.position[0] - .40
  const threshold: WalkWorld['blockers'][number] = {
    center: [(west + showerStep.east) / 2, tray.position[2]],
    halfWidth: (showerStep.east - west) / 2, halfDepth: .40,
    cos: 1, sin: 0, bottom: tray.position[1], top: showerStep.top, threshold: true,
  }
  return { ...world, staticBlockers: [...world.staticBlockers, threshold], blockers: [...world.blockers, threshold] }
}
