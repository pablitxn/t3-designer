import type { Apartment, Fixture } from '@t3-designer/scene-schema'
import { roomEdges } from '../../lib/fixture-sizing.ts'
import { chrome, Parts, white, type XYZ } from './parts.ts'
import { installedSlot } from './services.ts'

function pendant(p: Parts, [x, y, z]: XYZ, ceiling: number) {
  p.rod([x, ceiling - .012, z], [x, ceiling, z], .032, '#ded5c7', 'enamel', 20)
  p.curve([[x, ceiling, z], [x + .008, ceiling - .05, z + .004], [x - .004, y + .11, z], [x, y + .074, z]], .003, '#8e8171')
  p.rod([x, y + .026, z], [x, y + .079, z], .017, '#e1d7bc', 'enamel', 16)
  p.rod([x, y + .033, z], [x, y + .038, z], .018, '#aa956e', 'satin')
  p.ball([x, y, z], [.031, .04, .031], white, 'opal')
}

export function heating(p: Parts, apartment: Apartment, fixtures: Fixture[], id: string, cutaway: boolean) {
  const box = installedSlot(fixtures, id + '-radiator', 'radiator')
  if (!box) return
  const room = roomEdges(apartment, id), first = id === 'bedroom-1'
  const north = room.north + .09, south = room.south - .05
  const left = room.west + (first ? .09 : .05), right = room.east - (first ? .05 : .09)
  const wallZ = north + .032, valve = box.west - .042, paint = '#e6e5de'
  const height = apartment.floorRegions?.find(region => region.id === id)?.ceilingElevation ?? 2.7
  const service = apartment.walls.find(w => w.id.startsWith('projection-') && !w.baseElevation &&
    w.from[0] > left && w.from[0] < left + .38 && Math.abs(w.to[1] - south) < .001)
  for (let i = 0; i < 2; i++) {
    const y = .126 + i * .027, x = left + .026 + i * .026
    const path: XYZ[] = [[valve, box.bottom + .069, (box.north + box.south) / 2], [valve, y, wallZ], [x, y, wallZ]]
    if (first) {
      if (service) {
        const edge = service.from[1] - .025 - i * .025, face = x + service.thickness
        path.push([x, y, edge], [face, y, edge], [face, y, south - .025])
      } else path.push([x, y, south - .025])
      const endX = path[path.length - 1][0]
      path.push([endX, cutaway ? 1 : height - .346, south - .025])
      if (!cutaway) path.push([endX + .16, height - .346, south - .025])
      p.rod([box.east, y, wallZ], [right, y, wallZ], .007, paint)
    }
    p.pipe(path, .0075, paint, 'enamel', .021)
    for (let at = left + .277; at < valve; at += .64) p.rod([at, y, north], [at, y, wallZ], .009, '#cecfc6')
  }
  if (cutaway) return
  const midX = (room.west + room.east) / 2, midZ = (room.north + room.south) / 2
  pendant(p, [midX, height - .25, midZ], height)
  const entry = apartment.doors.find(d => d.id === id + '-entry')
  if (entry) {
    const x = room.west + entry.offset + entry.width + .118
    p.box([x, 1.016, south - .013], [.072, .073, .025], '#dfd1af', 'enamel', .005)
    p.box([x, 1.017, south - .026], [.047, .044, .008], '#eee1c6', 'enamel', .002)
  }
  if (first) {
    // The full-width lintel is visible in the reverse view. The second
    // bedroom's overhead return is already a dimensioned survey projection.
    p.box([(left + right) / 2, height - .171, south - .06], [right - left, .342, .12], '#edece5')
  }
}

function intercom(p: Parts, x: number, z: number) {
  const ivory = '#e1d2b2', y = 1.39
  p.box([x + .018, y, z], [.035, .226, .089], '#d2c3a5', 'paint', .006)
  p.box([x + .048, y, z], [.029, .204, .045], ivory, 'enamel', .012)
  for (const sign of [-1, 1]) {
    p.box([x + .05, y + sign * .086, z], [.054, .063, .056], ivory, 'enamel', .01)
    for (let i = -2; i <= 2; i++) p.box([x + .077, y + sign * .086 + i * .006, z], [.0015, .002, .026], '#998972')
  }
  const flex: XYZ[] = []
  for (let i = 0; i <= 115; i++) {
    const t = i / 115
    flex.push([x + .063 - t * .044 + .004 * Math.cos(i * 1.08),
      y - .11 - Math.sin(Math.PI * t) * .155, z + t * .041 + .005 * Math.sin(i * 1.08)])
  }
  p.curve(flex, .002, '#bcae8d', 'paint', 148, 5)
}

export function hallServices(p: Parts, apartment: Apartment, fixtures: Fixture[]) {
  const room = roomEdges(apartment, 'entrance'), west = room.west + .09, east = room.east - .05
  const north = room.north + .05, south = room.south - .05, mid = (north + south) / 2
  const height = apartment.floorRegions?.find(region => region.id === 'entrance')?.ceilingElevation ?? 2.7
  const panel = installedSlot(fixtures, 'entry-electrics', 'electrical-panel')
  if (panel) {
    const y = panel.bottom - .027, upper = height - .079, h = upper - y, width = south - north
    const face = east - .145
    for (const z of [north + .015, mid, south - .015]) p.box([face, y + h / 2, z], [.284, h, .023], '#eae2ca')
    for (const level of [y, upper]) p.box([face, level, mid], [.287, .031, width], '#eae2ca', 'paint', .002)
    p.box([face, y + .145, (mid + south) / 2], [.284, .018, width / 2], '#f0e9ce')
    p.box([panel.west + .012, upper - .122, panel.south + .085], [.018, .117, .119], '#e6e0d1', 'enamel', .006)
    p.box([panel.west - .004, upper - .119, panel.south + .085], [.022, .095, .098], '#e4dfcd', 'enamel', .003)
    for (let i = 0; i < 2; i++) {
      const by = y + .044 + i * .034
      p.rod([face, by, north], [face, by, south], .009, '#d6d3c7', 'enamel')
      const level = y + .077 + i * .044
      p.pipe([[east, level, north + .016], [west + .025, level, north + .016],
        [west + .025, level, south - .023], [east, level, south - .023]], .009, '#eae6d9', 'enamel')
      for (let j = 0; j < 3; j++) {
        const x = west + .262 + j * .763
        p.rod([x, level, north], [x, level, north + .021], .011, chrome, 'satin')
      }
    }
  }
  intercom(p, west, north + .134)
  p.box([east - .391, 1.12, south - .018], [.072, .075, .031], '#e9dbbd', 'enamel', .005)
  pendant(p, [(west + east) / 2, height - .2, mid], height)
}
