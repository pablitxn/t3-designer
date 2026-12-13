import assert from 'node:assert/strict'
import test from 'node:test'
import { polygonArea, polygonBounds, segmentWall, wallLength } from '@t3-designer/geometry'
import { ApartmentSchema, type Point2D } from '@t3-designer/scene-schema'
import { previewApartment } from '../../../apps/web/src/data/demo-preview.ts'
import { t3Apartment } from '../../../apps/web/src/data/t3.ts'

function contains([x, z]: Point2D, polygon: Point2D[]) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i]
    const [xj, zj] = polygon[j]
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) {
      inside = !inside
    }
  }
  return inside
}

// Each orthogonal cell has constant membership once split at every edge.
function* cells(points: Point2D[]) {
  const xs = [...new Set(points.map(([x]) => x))].sort((a, b) => a - b)
  const zs = [...new Set(points.map(([, z]) => z))].sort((a, b) => a - b)
  for (let xi = 1; xi < xs.length; xi++) {
    for (let zi = 1; zi < zs.length; zi++) {
      const point: Point2D = [(xs[xi - 1] + xs[xi]) / 2, (zs[zi - 1] + zs[zi]) / 2]
      yield { point, area: (xs[xi] - xs[xi - 1]) * (zs[zi] - zs[zi - 1]) }
    }
  }
}

function clearAreas(apartment: typeof t3Apartment) {
  // Use full wall boxes so door recesses do not count as room area. Testing
  // their union once per cell avoids double deductions at wall intersections.
  const walls = apartment.walls.map(wall => {
    const { min, max, width, depth } = polygonBounds([wall.from, wall.to])
    assert.ok(width === 0 || depth === 0, wall.id)
    const axis = width === 0 ? 0 : 1
    min[axis] -= wall.thickness / 2
    max[axis] += wall.thickness / 2
    return { min, max }
  })
  const corners = walls.flatMap(wall => [wall.min, wall.max])
  return apartment.rooms.map(room => {
    let clear = 0
    for (const { point, area } of cells([...room.polygon, ...corners])) {
      if (!contains(point, room.polygon)) continue
      const [x, z] = point
      if (!walls.some(({ min, max }) => x > min[0] && x < max[0] && z > min[1] && z < max[1])) clear += area
    }
    return clear
  })
}

test('floor area between wall faces matches each reported room area, excluding thresholds', () => {
  assert.equal(t3Apartment.rooms.length, 8)
  const areas = clearAreas(t3Apartment)
  t3Apartment.rooms.forEach((room, i) => {
    assert.ok(Math.abs(areas[i] - room.reportedArea) < 1e-9, `${room.id}: ${areas[i]} vs ${room.reportedArea} m²`)
  })
  const total = areas.reduce((sum, area) => sum + area, 0)
  const reported = t3Apartment.rooms.reduce((sum, room) => sum + room.reportedArea, 0)
  assert.ok(Math.abs(total - reported) < 1e-9)
  assert.ok(Math.abs(reported - 49.18) < 1e-9)
  assert.equal(t3Apartment.metadata.reportedCarrezArea, 49.18)
})

test('only the temporary preview increases the usable area in every room', () => {
  const areas = clearAreas(previewApartment)
  const reference = clearAreas(t3Apartment)
  assert.equal(areas.reduce((sum, area) => sum + area, 0).toFixed(2), '66.04')
  assert.equal(areas[previewApartment.rooms.findIndex(room => room.id === 'kitchen')].toFixed(2), '9.07')
  previewApartment.rooms.forEach((room, i) => {
    assert.ok(areas[i] > reference[i], room.id)
    assert.equal(room.reportedArea, t3Apartment.rooms[i].reportedArea)
  })
  assert.equal(previewApartment.metadata.reportedCarrezArea, 49.18)
  assert.ok(Math.abs(polygonArea(previewApartment.balcony!.polygon) - 1.26) < 1e-9)
})

test('the balcony starts at the outer facade and preserves its full area', () => {
  const balcony = t3Apartment.balcony!
  const facade = t3Apartment.walls.find(wall => wall.id === 'exterior-south')!
  assert.ok(Math.abs(polygonBounds(balcony.polygon).min[1] - (facade.from[1] + facade.thickness / 2)) < 1e-9)
  assert.equal(balcony.reportedArea, 1.26)
  assert.ok(Math.abs(polygonArea(balcony.polygon) - balcony.reportedArea) < 1e-9)
})

test('the reference and preview tile the stepped footprint without gaps or overlaps', () => {
  for (const apartment of [t3Apartment, previewApartment]) {
    const grossArea = apartment.rooms.reduce((sum, room) => sum + polygonArea(room.polygon), 0)
    assert.ok(Math.abs(polygonArea(apartment.perimeter) - grossArea) < 1e-9)
    const points = [...apartment.perimeter, ...apartment.rooms.flatMap(room => room.polygon)]
    for (const { point } of cells(points)) {
      const occupancy = apartment.rooms.filter(room => contains(point, room.polygon)).length
      assert.equal(occupancy, contains(point, apartment.perimeter) ? 1 : 0, point.join(','))
    }
  }
})

test('all door and window openings remove the intended wall area and remain inside their wall', () => {
  assert.equal(t3Apartment.doors.length, 8)
  for (const wall of t3Apartment.walls) {
    const doors = t3Apartment.doors.filter(door => door.wallId === wall.id)
    const windows = t3Apartment.windows.filter(window => window.wallId === wall.id)
    const solids = segmentWall(wall, [...doors, ...windows])
    const solidArea = solids.reduce((sum, segment) => sum + segment.length * segment.height, 0)
    const openingArea = [...doors, ...windows].reduce((sum, opening) => sum + opening.width * opening.height, 0)
    assert.ok(Math.abs(solidArea + openingArea - wallLength(wall) * wall.height) < 1e-9, wall.id)
  }
})

test('serialized scene retains observed openings, evidence, and metric axes', () => {
  const roundTrip = ApartmentSchema.parse(JSON.parse(JSON.stringify(t3Apartment)))
  assert.deepEqual(roundTrip, t3Apartment)
  assert.deepEqual(roundTrip.coordinateSystem, { x: 'east', y: 'up', z: 'south' })
  assert.equal(roundTrip.units, 'meters')
  assert.equal(roundTrip.windows.length, 4)
  assert.ok(roundTrip.windows.every(w => w.estimated && w.locationConfidence === 'observed' && w.evidence))
  assert.equal(roundTrip.doors.find(d => d.id === 'wc-entry')?.opensToward, -1)
  assert.deepEqual(roundTrip.doors.filter(door => door.locationConfidence === 'inferred').map(door => door.id), [])
})
