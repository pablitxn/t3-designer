import type { Apartment, HomeSurvey, Point2D, SurveyProjection, Wall } from '@t3-designer/scene-schema'
import { roomEdges } from './furnish.ts'

export function checkedNote(survey: HomeSurvey, index: number) {
  const checks = survey.checks ?? []
  for (let i = checks.length - 1; i >= 0; i--) {
    if (checks[i].record === index) return checks[i].note
  }
  return ''
}

export function remaining(survey: HomeSurvey) {
  return survey.records.flatMap((record, index) => record.kind === 'pending' && !checkedNote(survey, index) ? [record] : [])
}

/** Offsets run from the left on horizontal sides and from the top on
 * vertical sides, using the same view as the floor plan. */
function faces(apartment: Apartment, room: SurveyProjection['roomId']) {
  const { west, east, north, south } = roomEdges(apartment, room)
  return {
    left: west + (room === 'bedroom-1' ? .09 : .05),
    right: east - (room === 'bedroom-1' ? .05 : .09),
    top: north + (room === 'living' ? .05 : .09),
    bottom: south - (room === 'living' ? .09 : .05),
  }
}

export function projectionWall(apartment: Apartment, item: SurveyProjection): Wall | null {
  const { roomId, mounting, side, offset, length, depth } = item
  if (!side || offset === null || length === null || (mounting === 'ceiling' && item.height === null)) return null
  const { left, right, top, bottom } = faces(apartment, roomId)
  const horizontal = side === 'top' || side === 'bottom'
  const first = (horizontal ? left : top) + offset / 100, last = first + length / 100
  const limit = horizontal ? right : bottom, thickness = depth / 100
  const ceiling = apartment.floorRegions!.find(region => region.id === roomId)!.ceilingElevation
  const height = item.height === null ? ceiling : item.height / 100
  if (last > limit + 1e-6 || length <= 0 || depth <= 0 || height <= 0 || height > ceiling ||
    thickness >= (horizontal ? bottom - top : right - left)) throw new RangeError(item.id)
  const baseElevation = mounting === 'ceiling' ? ceiling - height : 0
  const edge = { left, right, top, bottom }[side]
  const axis = edge + (side === 'top' || side === 'left' ? 1 : -1) * thickness / 2
  const at = (u: number): Point2D => horizontal ? [u, axis] : [axis, u]
  for (const opening of [...apartment.doors, ...apartment.windows]) {
    const wall = apartment.walls.find(wall => wall.id === opening.wallId)!
    const [u, v] = horizontal ? [0, 1] : [1, 0]
    if (Math.abs(wall.from[v] - wall.to[v]) > 1e-6 || Math.abs(wall.from[v] - edge) > .091) continue
    const direction = Math.sign(wall.to[u] - wall.from[u])
    const start = wall.from[u] + direction * opening.offset, end = start + direction * opening.width
    const sill = 'sillHeight' in opening ? opening.sillHeight : 0
    if (Math.min(start, end) < last && Math.max(start, end) > first && baseElevation < sill + opening.height && baseElevation + height > sill) {
      throw new RangeError(item.id)
    }
  }
  return { id: 'projection-' + item.id, from: at(first), to: at(last), height, baseElevation, thickness, kind: 'interior', estimated: true }
}
