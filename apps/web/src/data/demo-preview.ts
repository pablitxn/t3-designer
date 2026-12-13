import { ApartmentSchema, type Door, type Fixture, type Point2D } from '@t3-designer/scene-schema'
import { APARTMENT_PLACEMENT, splitTargetBuildingFootprint } from './apartment-placement.ts'
import { currentFixtures, fixturesForApartment } from './current-state.ts'
import { decorFloor, mountPrint, placeDecor } from './demo-decor.ts'
import { t3Apartment } from './t3.ts'

// Temporary public preview. The plan, published snapshot, saved layouts and
// private projects stay in reference coordinates. Keep the courtyard wall fixed.
const sx = 1.08, sz = 1.05
const south = APARTMENT_PLACEMENT.bounds.maxZ
const wall = (id: string) => t3Apartment.walls.find(item => item.id === id)!
const spine = wall('service-spine')
const west = -.60
const wcEast = wall('wc-east').from[0]
const bathSouth = wall('bathroom-south').from[1]

// Widen the service rooms outwards, preserving the living room and balcony.
function previewX(x: number) {
  if (x === 0) return west
  if (x === wcEast) return west + 1.08
  return x * sx
}
function previewZ(z: number) {
  const base = south + (z - south) * sz
  if (z === bathSouth) return base - .16
  // Reserve enough space to walk past both open panels in the hall.
  if (z === spine.from[1]) return base - .18
  return base
}
function previewPoint([x, z]: Point2D): Point2D {
  return [previewX(x), previewZ(z)]
}

const [serviceEast, hallNorth] = previewPoint(spine.from)
const hallDepth = previewZ(wall('entrance-service').from[1]) - hallNorth
const closetDepth = previewZ(wall('closet-west').to[1]) - hallNorth
const kitchenDepth = south - previewZ(bathSouth)

// Rough openings in meters. Each jamb takes 28 mm and a fully open panel
// projects another 13.5 mm. Offsets follow the direction of each wall.
const openings: Record<string, Pick<Door, 'width' | 'offset'> & Partial<Pick<Door, 'hinge' | 'opensToward'>>> = {
  'main-entry': { width: .93, offset: south - hallNorth - .145 - .93 },
  'entrance-living': { width: 1, offset: (hallDepth - 1) / 2 },
  'bedroom-1-entry': { width: .90, offset: serviceEast + .22 - previewX(wall('bedroom-1-south').from[0]) },
  'bedroom-2-entry': { width: .90, offset: .26 },
  'bathroom-entry': { width: .90, offset: serviceEast - west - .18 - .90 },
  'closet-entry': { width: .86, offset: (closetDepth - .04 - .86) / 2, opensToward: -1 },
  'wc-entry': { width: .80, offset: .16, hinge: 'end' },
  'kitchen-passage': { width: kitchenDepth - .34, offset: .15 },
}

// Translate the balcony with the living room corner. Keep its projection,
// width and rail spacing intact so the facade stays registered to the site.
const balcony = t3Apartment.balcony!
const east = Math.max(...balcony.polygon.map(([x]) => x))
export const previewApartment = ApartmentSchema.parse({
  ...t3Apartment,
  perimeter: t3Apartment.perimeter.map(previewPoint),
  rooms: t3Apartment.rooms.map(room => ({ ...room, polygon: room.polygon.map(previewPoint) })),
  walls: t3Apartment.walls.map(wall => ({ ...wall, from: previewPoint(wall.from), to: previewPoint(wall.to) })),
  doors: t3Apartment.doors.map(door => ({ ...door, ...openings[door.id] })),
  windows: t3Apartment.windows.map(window => window.id === 'kitchen-window'
    ? { ...window, offset: previewX(east) - west - 1.88, width: 1.52 }
    : { ...window, offset: window.offset * sx, width: window.width * sx }),
  balcony: { ...balcony, polygon: balcony.polygon.map(([x, z]) => [x + east * (sx - 1), z]) },
})

const [minX, minZ] = previewPoint([0, 0])
const [maxX, maxZ] = previewPoint([APARTMENT_PLACEMENT.bounds.maxX, south])
export const previewPlacement = {
  ...APARTMENT_PLACEMENT,
  bounds: { minX, minZ, maxX, maxZ, width: maxX - minX, depth: maxZ - minZ },
}
export const previewSections = splitTargetBuildingFootprint(.2, previewPlacement.bounds)

const installedById = new Map(fixturesForApartment(previewApartment, true).map(item => [item.id, item]))
type Pair = [number, number]

// The WC partition and bedroom step occupy different rows of the plan.
// They can trade places on X, so interpolate the bedroom row independently.
function edges(axis: 0 | 1): Pair[] {
  const rooms = t3Apartment.rooms.filter(room => axis === 1 || !room.id.startsWith('bedroom'))
  const values = new Set(rooms.flatMap(room => room.polygon.map(p => p[axis])))
  return [...values].sort((a, b) => a - b).map(value => [value, axis === 0 ? previewX(value) : previewZ(value)])
}
const xEdges = edges(0), zEdges = edges(1)
const anchors = new Map(currentFixtures.map(fixture => {
  const installed = installedById.get(fixture.id)!
  const axis = (values: Pair[], i: 0 | 2) => [...values, [fixture.position[i], installed.position[i]] as Pair].sort((a, b) => a[0] - b[0])
  return [fixture.id, { fixture, installed, x: axis(xEdges, 0), z: axis(zEdges, 2) }]
}))

function project(value: number, marks: Pair[], from: 0 | 1) {
  const to = 1 - from
  // Let the layout validator reject points outside the apartment after
  // conversion. Clamping a drag here would silently move it onto a wall.
  const next = marks.findIndex(mark => mark[from] >= value)
  const i = next < 0 ? marks.length - 1 : Math.max(1, next)
  const b = marks[i]
  if (b[from] === value) return b[to]
  const a = marks[i - 1]
  return a[to] + (b[to] - a[to]) * (value - a[from]) / (b[from] - a[from])
}

export function previewFixture(fixture: Fixture): Fixture {
  const anchor = anchors.get(fixture.id)
  if (anchor?.fixture.mobility === 'fixed') return anchor.installed
  const [x, y, z] = fixture.position
  return { ...fixture, position: [
    z < spine.from[1] ? x * sx : project(x, anchor?.x ?? xEdges, 0),
    y, project(z, anchor?.z ?? zEdges, 0),
  ] }
}

export function referencePosition(id: string, point: Fixture['position']): Fixture['position'] {
  const anchor = anchors.get(id)
  if (anchor?.fixture.mobility === 'fixed') return [...anchor.fixture.position]
  const [x, y, z] = point
  return [z < hallNorth ? x / sx : project(x, anchor?.x ?? xEdges, 1), decorFloor(id) ?? y, project(z, anchor?.z ?? zEdges, 1)]
}

// Extend each run by one full-size cabinet. Both modules follow the same
// visibility toggle and each contributes its own collision and shadow bounds.
export function previewLayout(fixtures: Fixture[]): Fixture[] {
  const projected = fixtures.flatMap(item => {
    const placed = mountPrint(previewFixture(item), previewApartment)
    if (item.id !== 'k-drawers' && item.id !== 'k-south-cabinet') return [placed]
    const [x, y, z] = placed.position
    const extension: Fixture = { ...placed, id: item.id + '-extension', position: [x + .60, y, z] }
    return [placed, extension]
  })
  return projected.map(item => placeDecor(item, projected))
}

export const previewFixtures = previewLayout(currentFixtures)
