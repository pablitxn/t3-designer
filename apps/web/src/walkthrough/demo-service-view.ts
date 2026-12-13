import { isWalkPositionFree, type WalkSpawn, type WalkWorld } from './navigation.ts'

// The window view can start beside the fridge and the bathroom centroid
// faces back into the hall. Show the fixtures from just inside the opening.
export function demoServiceView(world: WalkWorld, id: string, eyeHeight: number): WalkSpawn | undefined {
  if (id !== 'kitchen' && id !== 'bathroom') return
  const kitchen = id === 'kitchen'
  const door = world.doors.find(item => item.id === (kitchen ? 'kitchen-passage' : 'bathroom-entry'))
  if (!door) return
  const [x, z] = door.center
  const position: WalkSpawn['position'] = kitchen ? [x - .06, z - .17] : [x - .08, z + .06]
  // Furniture can be moved into the doorway. Fall back to the regular search.
  if (!isWalkPositionFree(world, position, eyeHeight)) return
  return { position, yaw: kitchen ? Math.PI / 2 + .19 : Math.PI - .08, pitch: kitchen ? -.21 : -.30 }
}
