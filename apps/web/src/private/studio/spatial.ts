import { fixtureDimensions, type HomeSurvey, type Point2D, type ProjectSnapshot, type SurveyKey } from '@t3-designer/scene-schema'
import { estimated, metres, planDimensions } from '../survey/measurements.ts'
import { boilerBacking } from '../../lib/worktop.ts'
import type { IconName } from './icons.ts'

export type Apartment = ProjectSnapshot['apartment']
export type Room = Apartment['rooms'][number]
export type Dimension = {
  key: string; start: [number, number, number]; end: [number, number, number]
  text: string; local?: boolean; approximate?: boolean
}
export type FormatLength = (length: number) => string

export function roomIcon(id: string): IconName {
  if (id.startsWith('bedroom')) return 'bed'
  const icons: Record<string, IconName> = {
    living: 'sofa', kitchen: 'kitchen', entrance: 'door', bathroom: 'bath', wc: 'bath', closet: 'layers', balcony: 'plant',
  }
  return icons[id] ?? 'home'
}

export function extent(polygon: Point2D[]) {
  const x = polygon.map(point => point[0]), z = polygon.map(point => point[1])
  return { x1: Math.min(...x), x2: Math.max(...x), z1: Math.min(...z), z2: Math.max(...z) }
}

export function footprint(apartment: Apartment) {
  return [...apartment.perimeter, ...(apartment.balcony?.polygon ?? [])]
}

export function measuredSpan(survey: HomeSurvey | undefined, values: ReturnType<typeof metres> | undefined,
  key: SurveyKey | undefined, fallback: number, format: FormatLength) {
  if (!key || !survey || !values?.[key]) return { length: fallback, text: '∼ ' + format(fallback), approximate: true }
  const approximate = estimated(survey, key)
  const prefix = !approximate ? '' : survey.inputs[key]?.status === 'derived' ? '∼ ' : '≈ '
  return { length: values[key], text: prefix + format(values[key]), approximate }
}

// Use current survey corrections for clear spans. For irregular or unmeasured
// rooms show calculated plan extents, never label them as measured distances.
export function dimensions(scene: ProjectSnapshot, survey: HomeSurvey | undefined, roomId: string | null,
  selectedId: string | null, format: FormatLength): Dimension[] {
  const lines: Dimension[] = []
  const fixture = scene.fixtures.find(item => item.id === selectedId)
  const asset = fixture && scene.assets.find(item => item.id === fixture.assetId)
  if (fixture && asset) {
    const [width, height, depth] = fixtureDimensions(fixture, asset.dimensions)
    const x = width / 2, z = depth / 2, y = height + .1
    lines.push({ key: 'width', text: format(width), start: [-x, y, z + .11], end: [x, y, z + .11], local: true },
      { key: 'depth', text: format(depth), start: [x + .11, y, z], end: [x + .11, y, -z], local: true })
  }
  const values = survey && metres(survey)
  const rooms = scene.apartment.rooms
  const order = survey ? ['living', 'bedroom-1', 'bedroom-2', 'kitchen'] : rooms.slice(0, 5).map(room => room.id)
  for (const id of roomId ? [roomId] : order) {
    const room = rooms.find(item => item.id === id)
    if (!room) continue
    const box = extent(room.polygon)
    const y = scene.geometry.floor.elevation + 1.08
    const backing = roomId === 'kitchen' && boilerBacking(scene.apartment)
    if (backing && survey?.inputs.boilerReturnLength && values) {
      const { west, front, north, shoulder } = backing
      const length = measuredSpan(survey, values, 'boilerReturnLength', shoulder - north, format)
      const depth = measuredSpan(survey, values, 'boilerReturnDepth', front - west, format)
      lines.push({ key: 'boilerReturnLength', start: [front + .04, y, north], end: [front + .04, y, shoulder],
        text: length.text, approximate: length.approximate },
      { key: 'boilerReturnDepth', start: [west, y, shoulder + .04], end: [front, y, shoulder + .04],
        text: depth.text, approximate: depth.approximate })
    }
    if (values && survey?.inputs.bathAisleWidth && (id === 'bathroom' || id === 'wc')) {
      // The room extents include wall axes and a return. Anchor these
      // dimensions to finished faces so the aisle is never the full room.
      const north = box.z1 + .05, east = box.x2 - .05, west = box.x1 + .09
      const span = (key: SurveyKey, x: number, z: number, vertical = false) => {
        const { length, text, approximate } = measuredSpan(survey, values, key, 0, format)
        lines.push({ key, text, approximate, start: [x, y, z], end: vertical ? [x, y, z + length] : [x + length, y, z] })
      }
      if (id === 'bathroom') {
        span('bathAisleWidth', east - values.bathAisleWidth, north + values.vanityWidth / 2)
        span('showerClearance', east - values.showerClearance, north + values.bathAisleLength - values.showerWidth / 2)
        span('bathAisleLength', east - .13, north, true)
      } else {
        span('wcWidth', west, north + .14)
        span('wcShortDepth', west + values.wcReturnWidth / 2, north, true)
        span('wcDepth', west + (values.wcWidth + values.wcReturnWidth) / 2, north, true)
      }
      continue
    }
    const keys = planDimensions[id]
    const w = measuredSpan(survey, values, id === 'entrance' ? undefined : keys?.[0], box.x2 - box.x1, format)
    const d = measuredSpan(survey, values, keys?.[1], box.z2 - box.z1, format)
    const x = (box.x1 + box.x2 - w.length) / 2, z = (box.z1 + box.z2 - d.length) / 2
    const south = ['living', 'kitchen', 'wc', 'closet', 'bathroom'].includes(id)
    const west = ['bedroom-1', 'kitchen', 'wc', 'entrance'].includes(id)
    const end = south ? z + d.length + .13 : z - .13, side = west ? x - .13 : x + w.length + .13
    lines.push({ key: id + '-w', start: [x, y, end], end: [x + w.length, y, end], text: w.text, approximate: w.approximate },
      { key: id + '-d', start: [side, y, z], end: [side, y, z + d.length], text: d.text, approximate: d.approximate })
  }
  return lines
}

type Rectangle = [number, number, number, number]

// Keep labels on the visible portion of a projected span, sliding them away
// from editor controls and earlier labels. Omit a label if no space remains.
export function labelPoint(x: number, y: number, dx: number, dy: number, length: number,
  width: number, height: number, half: number, occupied: Rectangle[]) {
  const clip = (p: number, d: number, low: number, high: number) => Math.abs(d) < 1e-7
    ? (p < low || p > high ? [1, 0] : [-Infinity, Infinity])
    : d > 0 ? [(low - p) / d, (high - p) / d] : [(high - p) / d, (low - p) / d]
  const [left, right] = clip(x, dx, half + 5, width - half - 5)
  const [top, bottom] = clip(y, dy, 17, height - 17)
  const start = Math.max(left, top, 11 / length), end = Math.min(right, bottom, 1 - 11 / length)
  if (start > end) return
  let slots = [[start, end]]
  for (const [x0, y0, x1, y1] of occupied) {
    const [a, b] = clip(x, dx, x0 - half - 5, x1 + half + 5)
    const [c, d] = clip(y, dy, y0 - 17, y1 + 17)
    const lo = Math.max(a, c), hi = Math.min(b, d)
    if (lo >= hi || hi <= start || lo >= end) continue
    const rest = []
    for (const [s, e] of slots) {
      if (s < lo) rest.push([s, Math.min(e, lo)])
      if (e > hi) rest.push([Math.max(hi, s), e])
    }
    slots = rest
    if (!slots.length) return
  }
  let fraction = Infinity
  for (const [s, e] of slots) {
    const nearest = Math.max(s, Math.min(.5, e))
    if (Math.abs(nearest - .5) < Math.abs(fraction - .5)) fraction = nearest
  }
  const cx = x + dx * fraction, cy = y + dy * fraction
  occupied.push([cx - half, cy - 12, cx + half, cy + 12])
  return [cx, cy]
}
