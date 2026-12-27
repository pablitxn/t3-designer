import { demoSwitches, pendant } from '../lib/demo-lamp-placement.ts'
import { rayBlockerDistance, type WalkDoorPose, type WalkWorld } from './navigation.ts'

/** The shade clears a standing visitor but stops a jump directly beneath it. */
export function withDemoPendant(world: WalkWorld): WalkWorld {
  const { x, z, radius, drop, halfHeight, ceiling } = pendant
  const shade: WalkWorld['blockers'][number] = {
    center: [x, z], halfWidth: radius, halfDepth: radius, cos: 1, sin: 0,
    bottom: ceiling - drop - halfHeight, top: ceiling - drop + halfHeight, pendant: true,
  }
  return { ...world, staticBlockers: [...world.staticBlockers, shade], blockers: [...world.blockers, shade] }
}

/** Aim tolerance allows for a small rocker on a touch screen. Check visibility
 * to the actual plate so the tolerance cannot select it through a wall. */
export function aimsAtDemoSwitch(world: WalkWorld, pose: WalkDoorPose) {
  const origin: [number, number, number] = [pose.x, world.floorElevation + pose.feetOffset + pose.eyeHeight, pose.z]
  const horizontal = Math.cos(pose.pitch)
  const ray: [number, number, number] = [-horizontal * Math.sin(pose.yaw), Math.sin(pose.pitch), -horizontal * Math.cos(pose.yaw)]
  const shade = world.blockers.find(item => item.pendant)
  if (shade) {
    const distance = rayBlockerDistance(origin, ray, shade, 2.25)
    if (distance !== null && !world.blockers.some(other => other !== shade && rayBlockerDistance(origin, ray, other, distance) !== null)) return true
  }
  return demoSwitches.some(plate => {
    const dx = plate.x - origin[0], dy = plate.y - origin[1], dz = plate.z - origin[2]
    if (dx * Math.sin(plate.yaw) + dz * Math.cos(plate.yaw) >= 0) return false
    const distance = Math.hypot(dx, dy, dz)
    if (!(distance > .01 && distance <= 2)) return false
    const forward = dy * Math.sin(pose.pitch) - horizontal * (dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw))
    if (!(forward > 0 && distance ** 2 - forward ** 2 <= .14 ** 2)) return false
    const toward: [number, number, number] = [dx / distance, dy / distance, dz / distance]
    return !world.blockers.some(blocker => rayBlockerDistance(origin, toward, blocker, distance - .005) !== null)
  })
}
