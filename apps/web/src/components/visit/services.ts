import type { Apartment, Fixture } from '@t3-designer/scene-schema'
import { assetCatalog } from '../../data/current-state.ts'
import { fixtureBounds, roomEdges } from '../../lib/fixture-sizing.ts'
import { boilerBacking } from '../../lib/worktop.ts'
import { vanityTop } from './bath-fittings.ts'
import { counterFinish, stone } from './kitchen.ts'
import { chrome, Parts, white, type XYZ } from './parts.ts'
import { shower, vent } from './shower.ts'
import { steppedCounter } from './stepped-counter.ts'

export function installedSlot(fixtures: Fixture[], id: string, assetId: string) {
  const item = fixtures.find(f => f.id === id && f.assetId === assetId)
  const size = item?.dimensions ?? assetCatalog.find(a => a.id === assetId)?.dimensions
  return item && size ? fixtureBounds(item, size) : null
}

export function kitchenReturns(p: Parts, fixtures: Fixture[], cutaway: boolean, kitchenTerrazzo = false, apartment?: Apartment) {
  const backing = apartment && boilerBacking(apartment)
  // A fixed replacement keeps the measured slot. Only the original
  // appliances receive model-specific details such as pipework.
  function slot(id: string, assetId: string) {
    const item = backing && fixtures.find(f => f.id === id && f.mobility === 'fixed' && f.roomId === 'kitchen')
    return item?.dimensions ? fixtureBounds(item, item.dimensions) : installedSlot(fixtures, id, assetId)
  }
  const sink = slot('k-sink', 'sink-cabinet')
  const drawers = slot('k-drawers', 'base-cabinet')
  const oven = slot('k-oven', 'oven-cooktop')
  const window = slot('k-south-cabinet', 'base-cabinet')
  if (!sink || !drawers || !oven || !window) return
  if (backing) {
    const boiler = installedSlot(fixtures, 'k-boiler', 'boiler')
    const upper = installedSlot(fixtures, 'k-upper', 'wall-cabinet')
    const hood = installedSlot(fixtures, 'k-hood', 'extractor-hood')
    return steppedCounter(p, backing, { sink, drawers, oven, window, boiler, upper, hood }, cutaway, kitchenTerrazzo)
  }
  const w = sink.east - sink.west, top = drawers.top
  for (const [a, b] of [[oven.north, sink.north], [sink.south, window.south]]) {
    const z = (a + b) / 2
    p.box([sink.west + w / 2, top - .014, z], [w, .028, b - a], ...counterFinish(kitchenTerrazzo), .002)
    p.box([sink.west + w / 2 - .012, (top - .027) / 2, z], [w - .024, top - .03, b - a], '#ddb67f', 'oak')
  }
  const height = cutaway ? 1 - top : .556, len = window.south - oven.north
  p.box([sink.west + .009, top + height / 2, oven.north + len / 2], [.018, height, len], stone, 'stone')
  p.box([(drawers.east + sink.west) / 2, top + height / 2, oven.north + .008],
    [drawers.east - sink.west, height, .016], stone, 'stone')
  p.box([(window.east + sink.west) / 2, top + .033, window.south - .009],
    [window.east - sink.west, .066, .018], stone, 'stone', .0015)
}

/** Thin tile on a solid substrate. Keep a single continuous datum around
 * corners, including the cut row above the raised shower. */
function tile(p: Parts, start: number, end: number, wall: number, vertical: boolean, bottom: number, top: number, accent = false) {
  if (end - start < .003 || top <= bottom) return
  const cols = Math.max(1, Math.round((end - start) / .20)), w = (end - start) / cols
  const slab = (x: number, y: number, width: number, height: number, depth: number, color: string) => {
    const pos: XYZ = vertical ? [wall, y, x] : [x, y, wall]
    const size: XYZ = vertical ? [depth, height, width] : [width, height, depth]
    p.box(pos, size, color, 'glaze')
  }
  slab((start + end) / 2, (bottom + top) / 2, end - start, top - bottom, .006, '#bdbbb1')
  for (let col = 0; col < cols; col++) {
    for (let y = .008; y < top; y += .25) {
      const low = Math.max(y, bottom), high = Math.min(y + .25, top)
      if (high - low < .003) continue
      slab(start + (col + .5) * w, (low + high) / 2, w - .0024, high - low - .0024, .011, (col % 3 === 1 ? '#efefeb' : '#f1f0eb'))
    }
  }
  if (accent && top > 1.77) slab((start + end) / 2, 1.758, end - start, .014, .014, '#252621')
}

export function bathroom(p: Parts, apartment: Apartment, fixtures: Fixture[], cutaway: boolean, backlitMirror = false) {
  const room = roomEdges(apartment, 'bathroom'), wc = roomEdges(apartment, 'wc')
  const thickness = (id: string) => apartment.walls.find(w => w.id === id)?.thickness ?? .10
  const end = room.south - thickness('bathroom-south') / 2, east = room.east - .05, start = room.north + .05
  const ceiling = apartment.floorRegions?.find(region => region.id === 'bathroom')?.ceilingElevation ?? 2.7
  const top = cutaway ? 1 : 2.01
  const tray = installedSlot(fixtures, 'b-shower', 'shower-tray')
  const mirror = installedSlot(fixtures, 'b-mirror', 'wall-mirror')
  const door = apartment.doors.find(d => d.id === 'bathroom-entry')
  const vanityWall = wc.east + thickness('wc-east') / 2
  const backing = apartment.walls.find(w => w.id === 'shower-back')
  const rear = backing ? backing.from[0] + backing.thickness / 2 : room.west + .09
  // Measured positions are finished faces. Recess the tile bed and leave
  // only the glaze proud, including behind the parked shower screen.
  tile(p, start, end, east + (backing ? .0045 : -.008), true, .008, top)
  tile(p, rear, east, end + (backing ? .0045 : -.009), false, .008, cutaway ? 1 : 1.81)
  if (door) {
    tile(p, vanityWall, door.offset - .025, start + .008, false, .008, top, true)
    tile(p, door.offset + door.width + .024, east, start + .008, false, .008, top)
    if (!cutaway) p.box([door.offset - .095, 1.05, start + .025], [.077, .077, .029], white, 'enamel', .007)
  }
  tile(p, start, backing?.from[1] ?? wc.south + .05, vanityWall + (backing ? -.0045 : .007), true, .008, top)
  if (tray) {
    if (!backing) {
      const front = wc.south + .05, depth = tray.north - front
      const h = cutaway ? 1 : ceiling
      p.box([(rear + vanityWall) / 2, h / 2, front + depth / 2], [vanityWall - rear, h, depth - .005], '#eae9df')
    }
    tile(p, rear, vanityWall, tray.north - (backing ? .0045 : .003), false, tray.top, top)
    tile(p, tray.north, end, rear + (backing ? -.0045 : .01), true, tray.top, cutaway ? 1 : 2.21)
    shower(p, tray, east, ceiling, cutaway, end)
  }
  if (mirror && !cutaway && !backlitMirror) {
    const width = mirror.south - mirror.north, z = (mirror.north + mirror.south) / 2
    const x = vanityWall + .117, y = mirror.top
    p.box([x, y + .021, z], [.234, .042, width + .012], '#b97544', 'timber', .004)
    for (let i = 0; i < 6; i++) {
      const pos = mirror.north + (i + .5) * width / 6
      p.rod([x + .051, y, pos], [x + .051, y - .005, pos], .037, chrome, 'chrome', 24)
      p.rod([x + .051, y - .006, pos], [x + .051, y - .005, pos], .029, i % 2 ? '#f5efdf' : '#afaba0', i % 2 ? 'opal' : 'enamel', 24)
    }
  }
}

export function bathroomCounter(fixtures: Fixture[], bathroomTerrazzo = false) {
  const p = new Parts()
  const vanity = fixtures.find(f => f.id === 'b-vanity' && f.assetId === 'bathroom-vanity')
  const washer = installedSlot(fixtures, 'b-washer', 'washing-machine')
  if (vanity?.dimensions) {
    const edge = vanity.position[2] - vanity.dimensions[0] / 2
    const extension = washer && Math.abs(washer.south - edge) < .02 ? edge - washer.north : 0
    vanityTop(p, vanity.dimensions, vanity.position[1], extension, bathroomTerrazzo)
  }
  return p
}

export function toilet(p: Parts, apartment: Apartment, fixtures: Fixture[], cutaway: boolean) {
  const wc = roomEdges(apartment, 'wc')
  const projection = apartment.walls.find(w => w.id === 'wc-back-return')
  const rear = projection ? projection.from[1] - projection.thickness / 2 : wc.south - .05
  const left = wc.west + .09, right = apartment.walls.find(w => w.id === 'wc-niche-sill')?.to[0] ?? wc.east - .05
  const mid = (right + left) / 2
  const h = cutaway ? .99 : apartment.floorRegions?.find(region => region.id === 'wc')?.ceilingElevation ?? 2.7
  const tank = installedSlot(fixtures, 'wc-toilet', 'toilet')
  const ledge = '#eceadf'
  if (!projection) p.box([mid, Math.min(h, 1.04) / 2, rear - .01], [right - left, Math.min(h, 1.04), .019], ledge)
  if (tank) {
    const x = tank.west - .044, y = tank.top - .145
    p.pipe([[x, y, rear - .019], [x, y, rear - .118], [tank.west + .034, y, rear - .118]], .009, '#928472', 'satin')
    p.rod([x, y - .026, rear - .119], [x, y + .021, rear - .119], .012, '#8a745b', 'satin')
    p.rod([x - .018, y - .024, rear - .119], [x + .018, y - .024, rear - .119], .004, '#72614b', 'satin')
  }
  if (cutaway) return
  if (projection) {
    const edge = projection.to[0], depth = projection.thickness
    p.box([(edge + right) / 2, 1.045, rear + depth / 2], [right - edge, .023, depth], ledge, 'paint', .003)
    vent(p, [(left + edge) / 2, h - .342, rear - .01], 'z')
    return
  }
  p.box([(mid + left) / 2, (h + 1.04) / 2, rear - .068], [mid - left, h - 1.04, .135], ledge)
  p.box([(mid + right) / 2, 1.045, rear - .068], [right - mid, .023, .135], ledge, 'paint', .003)
  vent(p, [left + .175, h - .342, rear - .145], 'z')
}
