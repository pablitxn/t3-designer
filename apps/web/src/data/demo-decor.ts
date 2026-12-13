import { segmentWall, wallLength, wallRotation, type WallSegment } from '@t3-designer/geometry'
import { pointInEditorPolygon, type Apartment, type Fixture, type Wall } from '@t3-designer/scene-schema'
import { demoFixtureCatalog } from './demo-catalog.ts'

const entries = new Map(demoFixtureCatalog.map(entry => [entry.fixture.id, entry]))
const tops = new Set(['low-table', 'lisabo-v2', 'micke-v2', 'hemnes-v2', 'kallax-v2'])

/** A wall print faces the room. Dragging chooses the closest solid span.
 * A turn skips walls with no room for the frame in the requested direction. */
function printMount(item: Fixture, apartment: Apartment, turnDirection = 0) {
  const entry = entries.get(item.id)
  if (entry?.category !== 'art') return
  const room = apartment.rooms.find(room => room.id === item.roomId)!
  const [x, y, z] = item.position
  const [width, height, depth] = entry.asset.dimensions
  const margin = width / 2 + .10
  const openings = [...apartment.doors, ...apartment.windows]
  let best: { fixture: Fixture; wall: Wall; segment: WallSegment } | undefined
  let distance = Infinity
  let bestTurn = Infinity
  for (const wall of apartment.walls) {
    const length = wallLength(wall)
    const ux = (wall.to[0] - wall.from[0]) / length, uz = (wall.to[1] - wall.from[1]) / length
    const along = (x - wall.from[0]) * ux + (z - wall.from[1]) * uz
    const clearance = (wall.thickness + depth) / 2 + .001
    // Several walls run through more than one room, including the balcony facade.
    const limits = room.polygon.map(([px, pz]) => (px - wall.from[0]) * ux + (pz - wall.from[1]) * uz)
    for (const segment of segmentWall(wall, openings)) {
      const bottom = segment.bottom + (wall.baseElevation ?? 0)
      const start = Math.max(segment.offset, Math.min(...limits)) + margin
      const end = Math.min(segment.offset + segment.length, Math.max(...limits)) - margin
      if (end < start || bottom > y || bottom + segment.height < y + height) continue
      const t = Math.max(start, Math.min(along, end))
      for (const side of [-1, 1]) {
        const nx = -side * uz, nz = side * ux
        const rotation = (Math.atan2(nx, nz) + Math.PI * 2) % (Math.PI * 2)
        const turn = ((rotation - item.rotation) * turnDirection + Math.PI * 2) % (Math.PI * 2)
        const px = wall.from[0] + t * ux + clearance * nx, pz = wall.from[1] + t * uz + clearance * nz
        const d = Math.hypot(px - x, pz - z)
        if (turn > bestTurn || (turn === bestTurn && d >= distance)) continue
        if (![-width / 2, 0, width / 2].every(offset =>
          pointInEditorPolygon([px + offset * ux, pz + offset * uz], room.polygon))) continue
        distance = d
        bestTurn = turn
        best = { fixture: { ...item, position: [px, y, pz], rotation }, wall, segment }
      }
    }
  }
  if (best) return best
  throw new Error('No wall fits this print')
}

export function mountPrint(item: Fixture, apartment: Apartment, turnDirection = 0): Fixture {
  return printMount(item, apartment, turnDirection)?.fixture ?? item
}

/** In the dollhouse view retain the supporting spans up to door height.
 * The full physical walls already handle shadows and navigation. */
export function printWallSpans(apartment: Apartment, fixtures: Fixture[]) {
  const spans = new Map<string, { angle: number; center: [number, number]; size: [number, number, number]; color: string }>()
  for (const fixture of fixtures) {
    const mount = printMount(fixture, apartment)
    if (!mount) continue
    const { wall, segment } = mount
    const angle = wallRotation(wall), t = segment.offset + segment.length / 2
    spans.set(`${wall.id}-${segment.offset}`, {
      angle,
      center: [wall.from[0] + Math.cos(angle) * t, wall.from[1] - Math.sin(angle) * t],
      size: [segment.length, 2.04 - 1, wall.thickness],
      color: wall.kind === 'exterior' ? '#e9e7dc' : '#f1eee1',
    })
  }
  return [...spans]
}

/** Store only horizontal placement. The display height follows visible supports. */
export function decorFloor(id: string) {
  const entry = entries.get(id)
  return entry?.category === 'decor' ? entry.fixture.position[1] : undefined
}

export function placeDecor(item: Fixture, fixtures: Fixture[]): Fixture {
  const entry = entries.get(item.id)
  if (entry?.category !== 'decor') return item
  const [x, , z] = item.position, [width, , depth] = entry.asset.dimensions
  let y = entry.fixture.position[1]
  for (const support of fixtures) {
    if (support.roomId !== item.roomId || !tops.has(support.assetId)) continue
    const [w, h, d] = entries.get(support.id)!.asset.dimensions
    const dx = x - support.position[0], dz = z - support.position[2]
    const c = Math.cos(support.rotation), s = Math.sin(support.rotation)
    const cos = Math.abs(Math.cos(item.rotation - support.rotation)), sin = Math.abs(Math.sin(item.rotation - support.rotation))
    // Test the entire rotated footprint in the local coordinates of the tabletop.
    if (2 * Math.abs(dx * c - dz * s) + width * cos + depth * sin <= w &&
        2 * Math.abs(dx * s + dz * c) + width * sin + depth * cos <= d) {
      y = Math.max(y, support.position[1] + h)
    }
  }
  return { ...item, position: [x, y, z] }
}
