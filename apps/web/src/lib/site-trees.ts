import { polygonBounds } from '@t3-designer/geometry'
import { pointInEditorPolygon, type Point2D } from '@t3-designer/scene-schema'
import type { SolarPosition } from '@t3-designer/scene-model/solar'

export type TreeSite = {
  buildings: readonly { footprint: readonly Point2D[]; isTarget: boolean }[]
  roads: readonly { points: readonly Point2D[]; width: number }[]
}

export type Tree = { position: Point2D; height: number; radius: number; seed: number }

// Keep each silhouette stable when adjacent gardens are edited or reordered.
export function mappedPlant([x, z, radius, height]: [number, number, number, number]): Tree {
  const seed = Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(z * 100), 19349663)
  return { position: [x, z], radius, height, seed: seed >>> 0 }
}

// Approximate the projected crown on the grass. Fade out at the horizon
// instead of stretching this ground-only detail across the entire site.
export function treeShade(tree: Tree, sun: SolarPosition) {
  const [dx, dy, dz] = sun.direction
  if (!sun.isDaylight || dy <= 0) return null
  const { position: [x, z], height, radius } = tree
  const projection = height / Math.max(dy, .2)
  return {
    x: x - dx * projection * .64, z: z - dz * projection * .64,
    angle: Math.atan2(dx, dz), width: radius * 2.5,
    length: Math.hypot(radius * 2.5, Math.hypot(dx, dz) * projection * .76),
    opacity: .46 * Math.min(1, dy / .32),
  }
}

// Keep planting and leaf detail reproducible without touching global random state.
export function siteRandom(seed: number) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function nearSegment([x, z]: Point2D, a: Point2D, b: Point2D, clearance: number) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const lengthSquared = dx * dx + dz * dz
  const t = lengthSquared ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / lengthSquared)) : 0
  return (x - a[0] - t * dx) ** 2 + (z - a[1] - t * dz) ** 2 < clearance ** 2
}

function nearRing(point: Point2D, ring: readonly Point2D[], clearance: number) {
  return ring.some((a, i) => nearSegment(point, a, ring[(i + 1) % ring.length], clearance))
}

function withinBounds(point: Point2D, { min, max }: ReturnType<typeof polygonBounds>, margin: number) {
  return point[0] >= min[0] - margin && point[0] <= max[0] + margin
    && point[1] >= min[1] - margin && point[1] <= max[1] + margin
}

export function nearTree([x, z]: Point2D, trees: readonly Tree[], radius: number, spacing = 1) {
  for (const tree of trees) {
    const gap = (radius + tree.radius) * spacing
    const dx = x - tree.position[0]
    if (Math.abs(dx) >= gap) continue
    const dz = z - tree.position[1]
    if (Math.abs(dz) < gap && Math.hypot(dx, dz) < gap) return true
  }
  return false
}

/** Prepare bounds once per planting pass. Only nearby features need the
 * exact polygon and segment tests. The bounds include the full clearance. */
export function treeClearance({ buildings, roads }: TreeSite) {
  const plots = buildings.filter(b => b.footprint.length).map(({ footprint, isTarget }) =>
    ({ footprint, isTarget, bounds: polygonBounds(footprint) }))
  const lanes = roads.filter(r => r.points.length > 1).map(({ points, width }) =>
    ({ points, halfWidth: width / 2, bounds: polygonBounds(points) }))
  function nearRoad(point: Point2D, clearance: number) {
    for (const { points, halfWidth, bounds } of lanes) {
      const margin = halfWidth + clearance
      if (!withinBounds(point, bounds, margin)) continue
      for (let i = 1; i < points.length; i++) {
        if (nearSegment(point, points[i - 1], points[i], margin)) return true
      }
    }
    return false
  }
  function nearBuilding(point: Point2D, clearance: number, targetClearance = clearance) {
    for (const { footprint, isTarget, bounds } of plots) {
      const margin = isTarget ? targetClearance : clearance
      // Include the tolerance used for points on polygon edges.
      if (!withinBounds(point, bounds, Math.max(margin, 1e-8))) continue
      if (pointInEditorPolygon(point, footprint) || nearRing(point, footprint, margin)) return true
    }
    return false
  }
  return { nearRoad, nearBuilding }
}

/** Low planting beds along the garden side of the main walks. Gaps break up
 * the planting and keep paths between the lawn and the building open. */
export function gardenBorder({ buildings, roads }: TreeSite, parcel: Point2D[]): Tree[] {
  const ring = buildings.find(building => building.isTarget)?.footprint
  if (!ring) return []
  const { nearRoad, nearBuilding } = treeClearance({ buildings, roads })
  const plants: Tree[] = []
  const random = siteRandom(412)
  ring.forEach(([x, z], edge) => {
    const [ex, ez] = ring[(edge + 1) % ring.length]
    const length = Math.hypot(ex - x, ez - z)
    if (length < 10) return
    const dx = (ex - x) / length, dz = (ez - z) / length
    const outward = pointInEditorPolygon([(ex + x) / 2 - dz * .05, (ez + z) / 2 + dx * .05], ring) ? -1 : 1
    const count = Math.min(20, Math.floor(length / 8))
    for (let i = 0; i < count && plants.length < 72; i++) {
      const height = .55 + random() * .52
      for (let j = -3; j <= 3 && plants.length < 72; j++) {
        const t = (i + .5) * length / count + j * .62
        const offset = outward * (2.9 + random() * .37)
        const position: Point2D = [x + t * dx - offset * dz, z + t * dz + offset * dx]
        if (!pointInEditorPolygon(position, parcel) || nearRing(position, parcel, .85) || nearRoad(position, 2)) continue
        if (nearBuilding(position, 3.8, 2.7)) continue
        plants.push({ position, radius: .54 + random() * .27, height: height * (.72 + random() * .38), seed: Math.floor(random() * 4294967296) })
      }
    }
  })
  return plants
}

/** Illustrative groves only. Never add these to the survey or solar geometry.
 * The fixed candidate budget also bounds work on fully occupied sites. */
export function siteTrees({ buildings, roads }: TreeSite, seed = 143): Tree[] {
  const target = buildings.find(building => building.isTarget)
  if (!target) return []
  const [cx, cz] = polygonBounds(target.footprint).center
  const { nearRoad, nearBuilding } = treeClearance({ buildings, roads })
  const trees: Tree[] = []
  const random = siteRandom(seed)
  for (let grove = 0; grove < 150 && trees.length < 120; grove++) {
    const bearing = 2 * Math.PI * random()
    const distance = 15 + random() * 93
    const widthRatio = .21 + .15 * random()
    const count = 2 + Math.floor(4 * random())
    for (let i = 0; i < count && trees.length < 120; i++) {
      const offset = i ? 4 + random() * 6 : 0
      const angle = 2 * Math.PI * random()
      const x = cx + Math.sin(bearing) * distance + Math.cos(angle) * offset
      const z = cz + Math.cos(bearing) * distance + Math.sin(angle) * offset
      const position: Point2D = [x, z]
      const height = 5 + random() * (distance < 32 ? 3 : 8)
      const radius = height * widthRatio
      const treeSeed = Math.floor(random() * 4294967296)
      if (nearTree(position, trees, radius, .86)) continue
      if (nearRoad(position, radius + .5) || nearBuilding(position, radius + 1, radius + 5)) continue
      trees.push({ position, radius, height, seed: treeSeed })
    }
  }
  return trees
}
