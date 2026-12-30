import type { Apartment, Fixture, HomeSurvey } from '@t3-designer/scene-schema'
import { fixturesForApartment } from '../../data/current-state.ts'
import { demoFixtures } from '../../data/demo-catalog.ts'
import { metres } from './measurements.ts'
import { bathroomLayout } from './bathroom.ts'
import { floorFinishOffset, roomEdges } from '../../lib/fixture-sizing.ts'
import { boilerBacking, casingScale, sinkOffset } from '../../lib/worktop.ts'

export { roomEdges }

const floor = .015, turn = Math.PI / 2

/** Fit the existing service models to wall faces. The sink assembly includes
 * a tap above the worktop. The appliance depth and worktop depth are separate. */
export function installed(apartment: Apartment, survey: HomeSurvey): Fixture[] {
  const m = metres(survey)
  const k = roomEdges(apartment, 'kitchen'), living = roomEdges(apartment, 'living'), wc = roomEdges(apartment, 'wc')
  const west = k.west + .09, south = k.south - .09, east = k.east - .05
  const kitchenStart = survey.inputs.bathAisleWidth ? k.south - .14 - m.kitchenWidth : k.north
  const backing = boilerBacking(apartment)
  const north = backing?.north ?? kitchenStart + .05
  const sinkEnd = west + m.counterSink
  const ovenStart = sinkEnd + (backing ? m.counterPrep : 0)
  const ovenEnd = ovenStart + m.cooktopWidth
  // In the stepped layout the drawer bank ends at the passage jamb.
  const underWindow = east - .62 - sinkEnd, drawers = east - ovenEnd - (backing ? 0 : .08)
  const gap = m.kitchenWidth - m.counterCooktop - m.counterWindow
  const box = m.counterHeight - floor
  const elevation = backing ? m.counterHeight + m.boilerClearance : m.kitchenHeight - m.boilerHeight - m.boilerHead
  if ((!backing && gap + 1e-6 < m.sinkWidth) || m.sinkDepth > m.counterSink || m.cooktopDepth > m.counterCooktop) throw new RangeError('counterSink')
  if (backing && (m.counterPrep < .15 || drawers < .50 - 1e-6 || backing.front + m.boilerDepth > ovenStart + 1e-6)) throw new RangeError('counterPrep')
  if (underWindow < .35 || drawers < .50 - 1e-6 || m.counterCooktop < .38 || m.counterHeight < .55 || m.counterHeight > m.kitchenSill) throw new RangeError('kitchenLength')
  // The surveyed height stops at the casing. The catalog connectors
  // continue below it and must also stay above the stone.
  if (backing && (m.boilerClearance < m.boilerHeight * (casingScale - 1) ||
    elevation + m.boilerHeight > m.kitchenHeight + 1e-6)) throw new RangeError('boilerClearance')
  if (elevation <= m.counterHeight || m.boilerWidth + m.boilerSide > (backing ? m.boilerReturnLength : m.counterSink) + 1e-6 ||
    (!backing && m.boilerDepth >= m.counterCooktop)) throw new RangeError('boilerWidth')
  const sinkWidth = backing ? south - m.counterWindow - backing.shoulder : gap
  const sinkZ = (backing?.shoulder ?? north + m.counterCooktop) + sinkWidth / 2
  if (backing) {
    const rim = m.boilerSide + m.boilerWidth + m.boilerSinkGap
    const offset = sinkOffset(sinkWidth, m.sinkWidth, m.boilerReturnLength, m.boilerSide, m.boilerWidth, m.boilerSinkGap)
    if (m.boilerReturnLength - m.counterCooktop < .08 || sinkWidth < .30 - 1e-6) throw new RangeError('boilerReturnLength')
    if (m.counterSink - m.boilerReturnDepth < .08) throw new RangeError('boilerReturnDepth')
    if (m.cooktopWidth <= 0 || m.cooktopDepth <= 0) throw new RangeError('cooktopWidth')
    if (m.counterHeight + 1.25 > m.kitchenHeight + 1e-6) throw new RangeError('kitchenHeight')
    if (m.boilerWidth <= 0 || m.boilerHeight <= 0 || m.boilerDepth <= 0) throw new RangeError('boilerWidth')
    if (rim < m.boilerReturnLength + .006 - 1e-6 || rim + m.sinkWidth > m.kitchenWidth - .012 + 1e-6) throw new RangeError('boilerSinkGap')
    // The opening for the bowl must not span the corner joint.
    if (m.sinkWidth <= 0 || m.sinkDepth <= 0 || offset < -sinkWidth / 2 + .029) throw new RangeError('sinkWidth')
    if (m.counterSink - m.sinkDepth < .024 - 1e-6) throw new RangeError('sinkDepth')
  }
  const ovenX = ovenStart + m.cooktopWidth / 2
  const drawerX = ovenEnd + drawers / 2
  const result = fixturesForApartment(apartment, true)
  function fit(id: string, position: Fixture['position'], dimensions?: Fixture['dimensions']) {
    const item = result.find(f => f.id === id)!
    item.position = position
    if (dimensions) item.dimensions = dimensions
  }
  fit('k-fridge', [east - .305, floor, south - .325])
  fit('k-sink', [west + m.counterSink / 2, floor, sinkZ], [sinkWidth, box * 1.05 / .90, m.counterSink])
  fit('k-south-cabinet', [sinkEnd + underWindow / 2, floor, south - m.counterWindow / 2], [underWindow, box, m.counterWindow])
  fit('k-oven', [ovenX, floor, north + m.counterCooktop / 2], [m.cooktopWidth, box, m.counterCooktop])
  fit('k-drawers', [drawerX, floor, north + m.counterCooktop / 2], [drawers, box, m.counterCooktop])
  fit('k-microwave', [drawerX, m.counterHeight + .002, north + .23])
  fit('k-hood', [ovenX, m.counterHeight + .60, north + .25], [m.cooktopWidth, .65, .48])
  const boiler = result.find(f => f.id === 'k-boiler')!
  const boilerCentre = m.boilerSide + m.boilerWidth / 2
  boiler.dimensions = [m.boilerWidth, m.boilerHeight, m.boilerDepth]
  boiler.position = backing ? [backing.front + m.boilerDepth / 2, elevation, backing.north + boilerCentre]
    : [west + boilerCentre, elevation, north + m.boilerDepth / 2]
  if (backing) {
    boiler.rotation = turn
    const base = result.find(f => f.id === 'k-drawers')!
    result.push({ ...base, id: 'k-prep', position: [sinkEnd + m.counterPrep / 2, floor, north + m.counterCooktop / 2],
      dimensions: [m.counterPrep, box, m.counterCooktop], evidence: 'Fitted base between inside corner and hob.' })
  }
  if (survey.inputs.upperHeight && (m.upperHeight <= 0 || m.upperHeight + m.counterHeight + .56 > m.kitchenHeight)) throw new RangeError('upperHeight')
  if (backing) {
    const span = south - backing.shoulder
    fit('k-upper', [west + .16, m.counterHeight + .56, backing.shoulder + span / 2], [span - .02, m.upperHeight || .70, .32])
  } else fit('k-upper', [west + .16, m.counterHeight + .56, sinkZ], survey.inputs.upperHeight ? [.80, m.upperHeight, .32] : undefined)
  if (!survey.inputs.bathAisleWidth) fit('b-glass', [wc.east + .05, floor, k.north - .91])
  fit('living-radiator', [living.west + .05 + m.livingRadiatorDepth / 2, m.livingRadiatorTop - m.livingRadiatorHeight, kitchenStart - .12 - m.livingRadiatorWidth / 2],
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
  const ceiling = apartment.floorRegions?.find(r => r.id === 'bathroom')?.ceilingElevation ?? 2.7
  if (survey.inputs.bathAisleWidth) {
    const start = wc.north + .05
    const b = bathroomLayout(m, west, east, start, north)
    const basinX = b.vanityBack + m.vanityDepth / 2
    fit('b-shower', [(b.trayBack + b.trayEdge) / 2, floorFinishOffset, b.south - m.showerWidth / 2],
      [m.showerWidth, m.showerStep, m.showerDepth])
    fit('b-glass', [(b.vanityBack + b.trayEdge) / 2, floor, b.vanityEnd + b.glass / 2],
      [b.trayEdge - b.vanityBack, ceiling - floor, b.glass])
    fit('b-washer', [basinX, floor, start + b.washer / 2], [b.washer, .85, m.vanityDepth])
    fit('b-vanity', [basinX, .12, b.vanityEnd - b.unit / 2], [b.unit, .895, m.vanityDepth])
    fit('b-mirror', [b.vanityBack + .018, .925, start + m.vanityWidth / 2], [m.vanityWidth, 1, .035])
    fit('b-towel', [east - .06, .5, start + m.bathDoorLeaf + .31])
    fit('wc-toilet', [(west + b.wcEdge) / 2, floor, b.wcShort - .345])
  } else if (apartment.id === 't3-visit') {
    // Older visits have no independent bathroom readings.
    const vanityWall = wc.east + .05, end = k.north - .05
    const screenWidth = Math.min(.44, east - vanityWall - .66)
    const pivot = vanityWall + screenWidth
    const showerWidth = Math.min(.80, end - wc.south - .145)
    const trayBack = west + .018, rim = end - .02
    if (screenWidth < .24 || showerWidth < .6) throw new RangeError('wcWidth')
    fit('b-shower', [(trayBack + pivot) / 2, floor, rim - showerWidth / 2], [showerWidth, .15, pivot - trayBack])
    fit('b-glass', [vanityWall + screenWidth / 2, floor, rim - showerWidth - .044], [screenWidth, ceiling - floor, .088])
    const vanityStart = wc.north + .05 + .018
    const span = wc.south + .05 - vanityStart
    const unit = span - .61
    fit('b-washer', [vanityWall + .312, floor, vanityStart + .30])
    fit('b-vanity', [vanityWall + .26, .12, vanityStart + .61 + unit / 2], [unit, .895, .52])
    fit('b-mirror', [vanityWall + .022, .925, vanityStart + span / 2], [span, 1, .035])
  }
  if (apartment.id === 't3-visit') {
    const hall = roomEdges(apartment, 'entrance'), closet = roomEdges(apartment, 'closet')
    fit('entry-electrics', [east - .19, 2.16, hall.north + .255], [.29, .385, .11])
    const radiator = result.find(f => f.id === 'bedroom-1-radiator')!
    const window = apartment.windows.find(w => w.id === 'bedroom-1-window')!
    fit(radiator.id, [radiator.position[0], .125, radiator.position[2]],
      [Math.min(1.08, window.width * .74), Math.min(.50, m.largeSill - .145), .10])
    const shelf = (id: string, label: string, x: number, z: number, width: number, depth: number, angle: number) => {
      result.push({ id, label, assetId: 'wall-cabinet', roomId: 'closet', dimensions: [width, Math.min(1.94, m.closetHeight - .08), depth],
        position: [x, floor, z], rotation: angle, mobility: 'fixed', placementStatus: 'estimated',
        evidence: 'Visit · open shelving, approximate spans fitted inside the cupboard' })
    }
    const back = closet.east - .09, left = closet.north + .05
    const sideWidth = Math.min(.75, m.closetDepth - .43)
    if (sideWidth > .24 && m.closetWidth > .65) {
      shelf('closet-slats', 'Estante lateral de pino', closet.west + .155 + sideWidth / 2, left + .11, sideWidth, .20, 0)
      shelf('closet-rack', 'Estantes del fondo', back - .154, left + m.closetWidth / 2, m.closetWidth - .048, .28, -turn)
    }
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
