import type { Fixture, ProjectSnapshot } from '@t3-designer/scene-schema'
import { couchieMode, isCouchieWineUrl, twinsDimensions, twinsUrl } from '@t3-designer/asset-schema'
import { ease, type Envelope, type FixtureAction, type FixtureRig } from './fixture-rig.ts'

/** Reserve the strip ahead while sliding, and the strip behind on return.
 * A stroke can be longer than the object, as with the little nesting table. */
function slide(rig: FixtureRig, action: Pick<FixtureAction, 'kind' | 'id'>, axis: 'x' | 'z', delta: number) {
  const [w, h, d] = rig.size
  const slab = (start: number, end: number): Envelope => axis === 'z'
    ? [-w / 2, 0, start, w / 2, h, end] : [start, 0, -d / 2, end, h, d / 2]
  const edge = (axis === 'z' ? d : w) / 2
  const home = rig.model.position[axis]
  rig.release(() => { rig.model.position[axis] = home })
  return rig.action({ ...action, duration: Math.max(.44, Math.abs(delta) / 1.15),
    extension: delta < 0 ? slab(-edge + delta, -edge) : slab(edge, edge + delta),
    deployed: slab(-edge + delta, edge + delta),
    returnSpace: delta < 0 ? slab(edge + delta, edge) : slab(-edge, -edge + delta),
    sample(t) { rig.model.position[axis] = home + delta * ease(t) } })
}

export function chair(rig: FixtureRig, stool: boolean) {
  if (stool) rig.hitArea([0, rig.size[1] - .07, 0], [.25, .13, .25])
  slide(rig, { id: 'chair', kind: stool ? 'stool' : 'chair' }, 'z', -.35)
  // A stool has no front. A desk can block just one side.
  if (stool) slide(rig, { id: 'stool', kind: 'stool' }, 'z', .35)
}

function nestedPair(scene: ProjectSnapshot, table: Fixture) {
  return scene.fixtures.some(other => {
    const asset = scene.assets.find(a => a.id === other.assetId)
    if (!asset?.evidence?.includes(twinsUrl) || twinsDimensions.large.some((n, i) => (other.dimensions ?? asset.dimensions)[i] !== n)) return false
    const [x, y, z] = other.position, yaw = other.rotation
    // Only the measured, co-oriented arrangement has verified frame clearance.
    return Math.cos(yaw - table.rotation) > .99999 && Math.abs(y - table.position[1]) < .001 &&
      Math.hypot(x - .394 * Math.cos(yaw) - table.position[0], z + .394 * Math.sin(yaw) - table.position[2]) < .003
  })
}

/** Let the visitor clear a convertible sofa by aiming at the centre of its
 * coffee table. The rim still serves coffee or lifts the removable tray. */
export function movableTable(rig: FixtureRig, table: Fixture, scene: ProjectSnapshot, twins: boolean) {
  const size = table.dimensions ?? rig.size
  const nested = twins && twinsDimensions.small.every((n, i) => size[i] === n) && nestedPair(scene, table)
  let axis: 'x' | 'z' = 'x', distance = nested ? -.21 : 0
  for (const other of scene.fixtures) {
    const asset = scene.assets.find(a => a.id === other.assetId)
    if (!asset?.evidence?.split(/\s+/).some(isCouchieWineUrl)) continue
    const couchSize = other.dimensions ?? asset.dimensions
    const mode = couchieMode(couchSize)
    if (mode !== 'sofa' && mode !== 'single') continue
    const [w, , d] = couchSize
    const dx = table.position[0] - other.position[0], dz = table.position[2] - other.position[2]
    const sin = Math.sin(other.rotation), cos = Math.cos(other.rotation)
    const side = cos * dx - sin * dz, front = sin * dx + cos * dz
    const sx = Math.sin(other.rotation - table.rotation), sz = Math.cos(other.rotation - table.rotation)
    const half = (Math.abs(sx) * size[0] + Math.abs(sz) * size[2]) / 2
    if (front < d / 2 || front - half >= 1.5 || Math.abs(side) >= w / 2 + half) continue
    if (nested) {
      // Draw the small table out along its clear axis, past the sofa end.
      if (Math.abs(sz) > .99) distance = -(w / 2 + half + .07 + Math.sign(sz) * side) / Math.abs(sz)
    } else {
      axis = Math.abs(sx) > Math.abs(sz) ? 'x' : 'z'
      distance = (1.5 + half + .07 - front) / (axis === 'x' ? sx : sz)
    }
    break
  }
  if (!distance) return
  const index = axis === 'x' ? 0 : 2
  const move = slide(rig, { id: 'slide', kind: nested ? 'separate' : 'moveTable' }, axis, distance * rig.size[index] / size[index])
  const surface = rig.actions[0]
  rig.fallback = p => p.y > rig.size[1] + .02 || Math.hypot(p.x, p.z) > rig.size[0] * .35 ? surface : move
}
