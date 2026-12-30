import { ApartmentSchema, doorLeafAllowance, type Apartment, type Door, type HomeSurvey, type Point2D, type SurveyKey, type Wall, type Window as Opening } from '@t3-designer/scene-schema'
import { APARTMENT_PLACEMENT } from '../../data/apartment-placement.ts'
import { t3Apartment } from '../../data/t3.ts'
import { projectionWall, remaining } from './projections.ts'
import { metres } from './measurements.ts'
import { bathroomLayout } from './bathroom.ts'

function rectangle(w: number, n: number, e: number, s: number): Point2D[] {
  return [[w, n], [e, n], [e, s], [w, s]]
}

const outer = .09, inner = .05, end = outer + inner
const jambs = .056, header = .026

/** Retain the T3 adjacency graph and courtyard anchor. Dimensions are clear
 * face-to-face spans, whereas polygons finish at the wall axes. Independent
 * bedroom depths produce a small step, never a stretched window. */
export function measuredApartment(survey: HomeSurvey, visit = false): Apartment {
  const m = metres(survey)
  const service = m.kitchenLength + end
  const living = service + m.livingWidth + end, east = living + m.closetDepth + end
  const split = east - m.smallWidth - end, west = split - m.largeWidth - end
  const south = APARTMENT_PLACEMENT.bounds.maxZ, hall = south - m.livingDepth - end
  const north = hall - m.largeDepth - end, second = hall - m.smallDepth - end
  const closet = hall + m.closetWidth + end, bath = hall + .1 + m.hallDepth
  const kitchenStart = south - end - m.kitchenWidth
  const fit = survey.inputs.bathAisleWidth && bathroomLayout(m, outer, service - inner, bath + inner, kitchenStart + inner)
  const wc = fit?.wcAxis ?? m.wcWidth + end, kitchen = fit?.kitchenAxis ?? kitchenStart
  const toilet = fit ? fit.wcRear + fit.wcWall / 2 : bath + .1 + m.wcDepth
  const stepped = Math.abs(north - second) > 1e-7
  const secondDoorOffset = survey.inputs.smallDoorRight
    ? inner + m.smallWidth - m.smallDoorRight - m.smallDoorWidth - jambs / 2 : .26
  const height = Math.max(2.7, m.largeHeight, m.smallHeight, m.livingHeight, m.kitchenHeight, m.closetHeight)
  function check(condition: boolean, key: SurveyKey) {
    if (!condition) throw new RangeError(key)
  }
  check(west > .18 && west < service - .12 && split > service + 1.14, 'largeWidth')
  check(m.largeDepth > 2.45 && m.smallDepth > 2.45, 'largeDepth')
  check(m.smallWidth > 1.9 && m.smallDoorWidth > .40 && m.smallDoorHeight > 1.8, 'smallDoorWidth')
  check(secondDoorOffset > inner && split + secondDoorOffset + m.smallDoorWidth + jambs < living - .10,
    survey.inputs.smallDoorRight ? 'smallDoorRight' : 'smallDoorWidth')
  check(m.closetLeaf > .35 && m.closetLeaf + doorLeafAllowance + .10 <= m.closetWidth, 'closetLeaf')
  check(m.closetDepth > .35 && closet < south - .18, 'closetDepth')
  check(m.hallDepth >= .98 && m.wcWidth >= .72 && m.wcDepth >= .9, 'hallDepth')
  if (!fit) check(kitchen - toilet >= .90 && kitchen - bath >= 2.16, 'livingDepth')
  check(m.livingMinimum > 0 && m.livingMinimum <= m.livingWidth, 'livingMinimum')
  check(m.largeLeft + m.largeFrameWidth <= m.largeWidth && m.largeFrameWidth > .2, 'largeFrameWidth')
  check(m.smallLeft + m.smallFrameWidth <= m.smallWidth && m.smallFrameWidth > .2, 'smallFrameWidth')
  check(m.kitchenLeft + m.kitchenFrameWidth <= m.kitchenLength && m.kitchenFrameWidth > .2, 'kitchenFrameWidth')
  check(m.balconySide + m.balconyFrameWidth <= m.livingWidth && m.balconyFrameWidth > .2, 'balconyFrameWidth')
  check(m.balconyWidth >= m.balconyFrameWidth && m.balconyDepth > 0, 'balconyWidth')
  check(m.largeSill + m.largeFrameHeight <= m.largeHeight + 1e-6 && m.largeHeight >= 2.1, 'largeHeight')
  check(Math.max(m.smallSill + m.smallFrameHeight, m.smallDoorHeight + header) <= m.smallHeight + 1e-6, 'smallHeight')
  check(m.balconySill + m.balconyFrameHeight <= m.livingHeight + 1e-6 && m.livingHeight >= 2.16, 'livingHeight')
  check(m.kitchenSill + m.kitchenFrameHeight <= m.kitchenHeight + 1e-6 && m.kitchenHeight >= 2.16, 'kitchenHeight')
  check(m.closetHeight >= 1.95, 'closetHeight')
  check(m.smallRadiatorBase + m.smallRadiatorHeight <= m.smallSill && m.smallRadiatorWidth < m.smallWidth, 'smallRadiatorHeight')
  if (survey.inputs.smallRadiatorDepth) check(m.smallRadiatorDepth > 0 && m.smallRadiatorDepth < m.smallDepth, 'smallRadiatorDepth')
  if (survey.inputs.smallRadiatorLeft) check(m.smallRadiatorLeft + m.smallRadiatorWidth <= m.smallWidth + 1e-6, 'smallRadiatorLeft')
  check(m.livingRadiatorTop >= m.livingRadiatorHeight && m.livingRadiatorWidth < kitchenStart - bath - .1, 'livingRadiatorWidth')

  const polygons: Record<string, Point2D[]> = {
    'bedroom-1': rectangle(west, north, split, hall),
    'bedroom-2': rectangle(split, second, east, hall),
    living: rectangle(service, hall, living, south),
    entrance: rectangle(0, hall, service, bath),
    wc: rectangle(0, bath, wc, toilet),
    bathroom: [[wc, bath], [service, bath], [service, kitchen], [0, kitchen], [0, toilet], [wc, toilet]],
    kitchen: rectangle(0, kitchen, service, south),
    closet: rectangle(living, hall, east, closet),
  }
  if (fit) {
    const back = fit.trayBack - fit.backThickness / 2
    polygons.wc = [[0, bath], [wc, bath], [wc, toilet], [fit.split, toilet], [fit.split, fit.wcShort], [0, fit.wcShort]]
    polygons.bathroom = [[wc, bath], [service, bath], [service, kitchen], [back, kitchen], [back, toilet], [wc, toilet]]
    polygons.void = [[0, fit.wcShort], [fit.split, fit.wcShort], [fit.split, toilet], [back, toilet], [back, kitchen], [0, kitchen]]
  }
  // The return starts at finished faces, independent of bathroom partition
  // thickness. Keep the two original wall axes for the room's outer extents.
  const face = kitchenStart + inner
  const front = outer + m.boilerReturnDepth, shoulder = face + m.boilerReturnLength
  if (survey.inputs.boilerReturnLength) {
    check(m.boilerReturnLength > 0 && m.boilerReturnLength < m.kitchenWidth, 'boilerReturnLength')
    check(m.boilerReturnDepth > 0 && m.boilerReturnDepth < m.counterSink, 'boilerReturnDepth')
    polygons.kitchen = [[front, kitchen], [service, kitchen], [service, south], [0, south], [0, shoulder], [front, shoulder]]
  }
  const rooms = t3Apartment.rooms.map(room => ({ ...room, polygon: polygons[room.id] }))
  const ceilings: Record<string, SurveyKey> = {
    'bedroom-1': 'largeHeight', 'bedroom-2': 'smallHeight', kitchen: 'kitchenHeight',
    living: 'livingHeight', closet: 'closetHeight',
  }
  const floorRegions = rooms.map(({ id, polygon }) => {
    const key = ceilings[id]
    const observed = key && (survey.inputs[key]?.status === 'measured' || survey.corrections.some(c => c.key === key))
    return { id, polygon, floorElevation: 0, ceilingElevation: key ? m[key] : 2.7,
      evidence: { confidence: observed ? 'user' : 'inferred', note: key ? survey.inputs[key]!.source : 'Template ceiling, unmeasured' } }
  })
  if (fit) floorRegions.push({
    id: 'service-void', polygon: polygons.void, floorElevation: 0, ceilingElevation: 2.7,
    evidence: { confidence: 'inferred', note: 'Unmeasured volume behind the shower and WC return.' },
  })
  if (survey.inputs.boilerReturnLength) floorRegions.push({
    id: 'kitchen-void', polygon: rectangle(0, kitchen, front, shoulder), floorElevation: 0, ceilingElevation: m.kitchenHeight,
    evidence: { confidence: 'inferred', note: 'Enclosed footprint under the boiler backing.' },
  })

  const boundary: [string, Point2D][] = [['exterior-north', [west, north]]]
  if (stepped) boundary.push(['north-return', [split, north]])
  boundary.push(['north-small', [split, second]], ['exterior-east', [east, second]],
    ['exterior-closet-south', [east, closet]], ['exterior-living-east', [living, closet]],
    ['exterior-south', [living, south]], ['exterior-west', [0, south]],
    ['exterior-entrance-north', [0, hall]], ['exterior-bedroom-west', [west, hall]])
  const perimeter = boundary.map(([, p]) => p)
  const inside = (id: string, from: Point2D, to: Point2D, thickness = .1): Wall => ({ id, from, to, kind: 'interior', thickness, estimated: true, height })
  const walls: Wall[] = [
    ...boundary.map(([id, from], index): Wall => ({ id, from, to: perimeter[(index + 1) % perimeter.length], kind: 'exterior', thickness: .18, estimated: true, height })),
    inside('bedroom-divider', [split, Math.max(north, second)], [split, hall]),
    inside('bedroom-1-south', [west, hall], [split, hall]),
    inside('bedroom-2-south', [split, hall], [east, hall]),
    inside('service-spine', [service, hall], [service, kitchen]),
    inside('entrance-service', [0, bath], [service, bath]),
    inside('wc-east', [wc, bath], [wc, fit?.trayStart ?? toilet], fit?.divider),
    inside('wc-south', [0, toilet], [fit?.wcEdge ?? wc, toilet], fit?.wcWall),
    inside('bathroom-south', [0, kitchen], [service, kitchen], fit?.shared),
    inside('kitchen-living', [service, kitchen], [service, south]),
    inside('closet-west', [living, hall], [living, closet]),
  ]
  if (survey.inputs.boilerReturnLength) {
    const axis = (outer + front) / 2
    walls.push({ ...inside('kitchen-return', [axis, face], [axis, shoulder], m.boilerReturnDepth), height: m.kitchenHeight })
  }
  if (fit) {
    const centre = (fit.wcShort + fit.wcRear) / 2, depth = fit.wcRear - fit.wcShort
    const back = fit.trayBack - fit.backThickness / 2
    walls.push(
      inside('wc-back-return', [outer, centre], [fit.split, centre], depth),
      { ...inside('wc-niche-sill', [fit.split, centre], [fit.wcEdge, centre], depth), height: 1.04 },
      inside('shower-back', [back, fit.trayStart], [back, fit.south], fit.backThickness),
    )
    const gap = fit.trayStart - fit.wcRear - fit.wcWall
    if (gap > 1e-6) {
      const z = fit.trayStart - gap / 2
      walls.push(inside('shower-lining', [outer, z], [fit.wcEdge, z], gap))
    }
  }

  const openings: Record<string, Partial<Door>> = {
    'main-entry': { offset: south - hall - .14 - .80, width: .80 },
    'entrance-living': { offset: (bath - hall - .80) / 2, width: .80 },
    'bedroom-1-entry': { offset: service + .22 - west, width: .80 },
    'bedroom-2-entry': { offset: secondDoorOffset, width: m.smallDoorWidth + jambs, height: m.smallDoorHeight + header },
    'bathroom-entry': fit ? {
      offset: fit.doorOffset, width: fit.opening, frameWidth: m.bathDoorFrame,
      appearance: 'panel', hinge: 'end', opensToward: 1, locationConfidence: 'inferred',
    } : { offset: service - .13 - .64, width: .64 },
    'wc-entry': { offset: .15, width: .62 },
    'closet-entry': { offset: inner + (m.closetWidth - m.closetLeaf - doorLeafAllowance) / 2,
      width: m.closetLeaf + doorLeafAllowance, height: Math.min(2.04, m.closetHeight - .07), hinge: 'end' },
    'kitchen-passage': { offset: .15 + (kitchenStart - kitchen), width: south - kitchenStart - .34 },
  }
  if (visit) {
    // Keep an entry on the end wall if a future correction leaves too little
    // space for the leaf and both jambs on the short north return.
    if (west >= 1.04) openings['main-entry'] = {
      wallId: 'exterior-entrance-north', offset: .145, width: .80, hinge: 'start', opensToward: 1,
    }
    for (const id of ['bedroom-1-entry', 'bedroom-2-entry']) {
      Object.assign(openings[id], { appearance: 'panel', hinge: 'start', opensToward: -1 })
    }
  }
  for (const size of ['large', 'small'] as const) {
    for (const axis of ['Width', 'Height'] as const) {
      const key = `${size}Clear${axis}` as const
      if (survey.inputs[key]) check(m[key] > .1 && m[key] < m[`${size}Frame${axis}`], key)
    }
  }
  const windows: Record<string, Partial<Opening>> = {
    'bedroom-1-window': { offset: outer + m.largeLeft, clearWidth: m.largeClearWidth || undefined, clearHeight: m.largeClearHeight || undefined, width: m.largeFrameWidth, height: m.largeFrameHeight, sillHeight: m.largeSill },
    'bedroom-2-window': { wallId: 'north-small', offset: inner + m.smallLeft, clearWidth: m.smallClearWidth || undefined, clearHeight: m.smallClearHeight || undefined, width: m.smallFrameWidth, height: m.smallFrameHeight, sillHeight: m.smallSill },
    'kitchen-window': { offset: living - outer - m.kitchenLeft - m.kitchenFrameWidth, width: m.kitchenFrameWidth, height: m.kitchenFrameHeight, sillHeight: m.kitchenSill },
    'balcony-access': { offset: outer + m.balconySide, width: m.balconyFrameWidth, height: m.balconyFrameHeight, sillHeight: m.balconySill },
  }
  const balconyEnd = living - outer - m.balconySide + (m.balconyWidth - m.balconyFrameWidth) / 2
  const apartment = ApartmentSchema.parse({
    ...t3Apartment, id: visit ? 't3-visit' : 't3-measured', name: survey.title,
    rooms, floorRegions, perimeter, walls,
    doors: t3Apartment.doors.map(door => ({ ...door, ...openings[door.id], evidence: visit
      ? 'Visit reconstruction. Door offsets and swing remain provisional.'
      : 'Template swing and provisional offset. Clear span and leaf are distinct readings.' })),
    windows: t3Apartment.windows.map(window => ({ ...window, ...windows[window.id], evidence: 'Outside frame dimensions. See the architecture survey for offsets and residuals.' })),
    balcony: { ...t3Apartment.balcony, polygon: rectangle(balconyEnd - m.balconyWidth, south + outer, balconyEnd, south + outer + m.balconyDepth) },
    metadata: {
      ...t3Apartment.metadata, source: survey.title, description: 'Private reconstruction with room-specific survey evidence.',
      assumptions: ['Template wall thicknesses, site registration and unmeasured offsets are illustrative. Reported areas are retained from the plan.'],
      unresolved: remaining(survey).map(entry => entry.label + ' · ' + entry.note),
    },
  })
  for (const item of survey.projections ?? []) {
    const wall = projectionWall(apartment, item)
    if (wall) apartment.walls.push(wall)
  }
  return apartment
}
