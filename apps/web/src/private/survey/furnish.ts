import type { Apartment, Fixture, HomeSurvey } from '@t3-designer/scene-schema'
import { fixturesForApartment } from '../../data/current-state.ts'
import { demoFixtures } from '../../data/demo-catalog.ts'
import { metres } from './measurements.ts'

export function roomEdges(apartment: Apartment, roomId: string) {
  const polygon = apartment.rooms.find(room => room.id === roomId)!.polygon
  const x = polygon.map(point => point[0]), z = polygon.map(point => point[1])
  return { west: Math.min(...x), east: Math.max(...x), north: Math.min(...z), south: Math.max(...z) }
}

const floor = .015, turn = Math.PI / 2

/** Fit the existing service models to wall faces. The sink assembly includes
 * a tap above the worktop. The appliance depth and worktop depth are separate. */
export function installed(apartment: Apartment, survey: HomeSurvey): Fixture[] {
  const m = metres(survey)
  const k = roomEdges(apartment, 'kitchen'), living = roomEdges(apartment, 'living')
  const west = k.west + .09, north = k.north + .05, south = k.south - .09, east = k.east - .05
  const sinkEnd = west + m.counterSink
  const ovenEnd = sinkEnd + m.cooktopWidth
  const underWindow = east - .62 - sinkEnd, drawers = east - ovenEnd - .08
  const gap = m.kitchenWidth - m.counterCooktop - m.counterWindow
  const box = m.counterHeight - floor
  const elevation = m.kitchenHeight - m.boilerHeight - m.boilerHead
  if (gap + 1e-6 < m.sinkWidth || m.sinkDepth > m.counterSink || m.cooktopDepth > m.counterCooktop) throw new RangeError('counterSink')
  if (underWindow < .35 || drawers < .50 || m.counterCooktop < .38 || m.counterHeight < .55 || m.counterHeight > m.kitchenSill) throw new RangeError('kitchenLength')
  if (elevation <= m.counterHeight || m.boilerWidth + m.boilerSide > m.counterSink + 1e-6 || m.boilerDepth >= m.counterCooktop) throw new RangeError('boilerWidth')
  const sinkZ = north + m.counterCooktop + gap / 2
  const ovenX = sinkEnd + m.cooktopWidth / 2
  const drawerX = ovenEnd + drawers / 2
  const result = fixturesForApartment(apartment, true)
  function fit(id: string, position: Fixture['position'], dimensions?: Fixture['dimensions']) {
    const item = result.find(f => f.id === id)!
    item.position = position
    if (dimensions) item.dimensions = dimensions
  }
  fit('k-fridge', [east - .305, floor, south - .325])
  fit('k-sink', [west + m.counterSink / 2, floor, sinkZ], [gap, box * 1.05 / .90, m.counterSink])
  fit('k-south-cabinet', [sinkEnd + underWindow / 2, floor, south - m.counterWindow / 2], [underWindow, box, m.counterWindow])
  fit('k-oven', [ovenX, floor, north + m.counterCooktop / 2], [m.cooktopWidth, box, m.counterCooktop])
  fit('k-drawers', [drawerX, floor, north + m.counterCooktop / 2], [drawers, box, m.counterCooktop])
  fit('k-microwave', [drawerX, m.counterHeight + .002, north + .23])
  fit('k-hood', [ovenX, m.counterHeight + .60, north + .25], [m.cooktopWidth, .65, .48])
  fit('k-boiler', [west + m.boilerSide + m.boilerWidth / 2, elevation, north + m.boilerDepth / 2], [m.boilerWidth, m.boilerHeight, m.boilerDepth])
  if (survey.inputs.upperHeight && (m.upperHeight <= 0 || m.upperHeight + m.counterHeight + .56 > m.kitchenHeight)) throw new RangeError('upperHeight')
  fit('k-upper', [west + .16, m.counterHeight + .56, sinkZ], survey.inputs.upperHeight ? [.80, m.upperHeight, .32] : undefined)
  fit('b-glass', [roomEdges(apartment, 'wc').east + .05, floor, k.north - .91])
  fit('living-radiator', [living.west + .05 + m.livingRadiatorDepth / 2, m.livingRadiatorTop - m.livingRadiatorHeight, k.north - .12 - m.livingRadiatorWidth / 2],
    [m.livingRadiatorWidth, m.livingRadiatorHeight, m.livingRadiatorDepth])
  for (const id of ['bedroom-1', 'bedroom-2']) {
    const window = apartment.windows.find(w => w.id === id + '-window')!
    const wall = apartment.walls.find(w => w.id === window.wallId)!
    const small = id === 'bedroom-2'
    const centre = small && survey.inputs.smallRadiatorLeft ? .05 + m.smallRadiatorLeft + m.smallRadiatorWidth / 2 : window.offset + window.width / 2
    const depth = small && survey.inputs.smallRadiatorDepth ? m.smallRadiatorDepth : .10
    const distance = small && survey.inputs.smallRadiatorDepth ? .09 + depth / 2 : .15
    fit(id + '-radiator', [wall.from[0] + centre, small ? m.smallRadiatorBase : .10, wall.from[1] + distance],
      small ? [m.smallRadiatorWidth, m.smallRadiatorHeight, depth] : [.90, Math.min(.54, m.largeSill - .13), .1])
  }
  return result
}

/** Independent starting points in real units. Furniture never scales with the
 * apartment. Leave the bedroom doors, hall, kitchen and balcony route clear. */
export function design(apartment: Apartment, fixed: Fixture[], guest: boolean): Fixture[] {
  const furniture = fixed.filter(item => item.id !== 'living-table')
  const a = roomEdges(apartment, 'bedroom-1'), b = roomEdges(apartment, 'bedroom-2')
  const l = roomEdges(apartment, 'living')
  function place(product: string, roomId: string, x: number, z: number, rotation = 0, id?: string, y = floor) {
    const source = demoFixtures.find(item => item.assetId.startsWith(product + '-v'))!
    furniture.push({ ...source, id: id ?? source.id, position: [x, y, z], rotation, roomId })
  }
  // The headboard faces across the room, leaving the radiator unobstructed.
  const bedZ = a.north + Math.min(1.78, (a.south - a.north) / 2)
  place('fagelfjallet', 'bedroom-1', a.west + 1.16, bedZ, turn)
  place('hemnes', 'bedroom-1', a.west + .32, bedZ - 1.07, turn)
  place('hemnes', 'bedroom-1', a.west + .32, bedZ + 1.07, turn, 'bedside-south')
  place('monstera', 'bedroom-1', a.east - .47, a.north + .52)
  place('fiskbo', 'bedroom-1', a.west + .104, bedZ, turn, undefined, 1.31)
  if (guest) {
    place('fagelfjallet', 'bedroom-2', b.east - .91, b.north + 1.44, 0, 'guest-bed')
    place('hemnes', 'bedroom-2', b.west + .35, b.north + .62, 0, 'guest-bedside')
    place('ekrar', 'bedroom-2', b.east - .48, b.south - .51)
  } else {
    place('micke', 'bedroom-2', b.east - .37, b.north + 1.12, -turn)
    place('marius', 'bedroom-2', b.east - 1.04, b.north + 1.12, -turn)
    place('kallax', 'bedroom-2', b.east - .32, b.south - .60, -turn)
    place('strandmon', 'bedroom-2', b.west + .59, b.north + 2.24, turn + .16)
    place('sansevieria', 'bedroom-2', b.west + .32, b.north + .42)
  }
  const loungeZ = l.north + 2.28
  place('klippan', 'living', l.east - .56, loungeZ, -turn)
  place('elsystem', 'living', l.east - 1.42, loungeZ, 0, undefined, .011)
  place('gladom', 'living', l.east - 1.45, loungeZ + (guest ? .45 : 0))
  place('rodalm', 'living', l.east - .11, loungeZ, -turn, undefined, 1.17)
  const tableX = l.east - 1.28, tableZ = l.south - 1.35
  place('lisabo', 'living', tableX, tableZ)
  for (const side of [-1, 1]) {
    place('marius', 'living', tableX + side * .38, tableZ + .54, Math.PI, 'dining-south-' + side)
    if (guest) place('marius', 'living', tableX + side * .38, tableZ - .54, 0, 'dining-north-' + side)
  }
  place('parlhagg', 'living', tableX, tableZ, 0, undefined, .755)
  return furniture
}
