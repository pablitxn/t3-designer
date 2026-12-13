import { pointInEditorPolygon, type Fixture, type Point2D } from '@t3-designer/scene-schema'
import { t3Apartment } from '../data/t3.ts'

// Exact seeds persisted before the wall allowance was introduced. Never infer a
// migration from a similar model, a nearby position or a user-supplied room ID.
const seeds = new Map<string, Fixture['position']>([
  ['k-fridge', [1.7700000000000002, .015, 7.888181818181817]],
  ['k-microwave', [1.67, .925, 6.741818181818182]],
  ['living-table', [5.101698113207548, .015, 7.718181818181817]],
  ['demo-strandmon-v1', [2.95, .015, 4.55]],
  ['demo-dyvlinge-v2', [4.801698113207548, .015, 4.7]],
  ['demo-fagelfjallet-v1', [2.3516981132075476, .015, 1.75]],
])

function rectangle(west: number, north: number, east: number, south: number): Point2D[] {
  return [[west, north], [east, north], [east, south], [west, south]]
}

// Keep the old room order for placements on shared edges.
const divider = 4.038840970350405, east = 6.701698113207549, livingEast = 5.601698113207548
const entranceSouth = 4.527272727272727, wcSouth = 5.735606060606061, bathSouth = 6.381818181818182, south = 8.318181818181817
const rooms: [string, Point2D[]][] = [
  ['bedroom-1', rectangle(.6645552560646903, 0, divider, 3.5)],
  ['bedroom-2', rectangle(divider, 0, east, 3.5)],
  ['living', rectangle(2.2, 3.5, livingEast, south)],
  ['entrance', rectangle(0, 3.5, 2.2, entranceSouth)],
  ['wc', rectangle(0, entranceSouth, .72, wcSouth)],
  ['bathroom', [[.72, entranceSouth], [2.2, entranceSouth], [2.2, bathSouth], [0, bathSouth], [0, wcSouth], [.72, wcSouth]]],
  ['kitchen', rectangle(0, bathSouth, 2.2, south)],
  ['closet', rectangle(livingEast, 3.5, east, 4.463636363636364)],
]

/** Rebase movement within the destination room. A rotation in place follows the new seed. */
export function recalibrateDemoPosition(original: Fixture, baseline: Pick<Fixture, 'position' | 'rotation'>, position: Fixture['position']): Fixture['position'] {
  const seed = seeds.get(original.id)
  if (!seed || JSON.stringify(baseline.position) !== JSON.stringify(seed) || baseline.rotation !== (original.id === 'k-fridge' ? Math.PI : 0)) throw new Error('Changed baseline')
  if (position.length !== 3 || !position.every(Number.isFinite) || position[1] !== seed[1]) throw new Error('Invalid placement')
  const [x, , z] = position
  if (x === seed[0] && z === seed[2]) return original.position
  const source = rooms.find(([, polygon]) => pointInEditorPolygon([x, z], polygon))
  const target = t3Apartment.rooms.find(room => room.id === source?.[0])
  if (!source || !target) throw new Error('Unknown room')

  // Split both axes at the WC corner so the L-shaped bathroom keeps its notch.
  const project = (value: number, axis: 0 | 1) => {
    const edges = (polygon: Point2D[]) => [...new Set(polygon.map(point => point[axis]))].sort((a, b) => a - b)
    const from = edges(source[1]), to = edges(target.polygon)
    if (from.length !== to.length) throw new Error('Changed room shape')
    const i = from.length === 3 && value > from[1] ? 1 : 0
    // Keep an edge placement just inside its source room when a junction moves.
    const fraction = Math.max(1e-7, Math.min(1 - 1e-7, (value - from[i]) / (from[i + 1] - from[i])))
    return to[i] + fraction * (to[i + 1] - to[i])
  }
  return [project(x, 0), original.position[1], project(z, 1)]
}
