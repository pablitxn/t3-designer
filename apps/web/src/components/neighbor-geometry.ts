import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { polygonArea, polygonCentroid, roofRidgeFrame } from '@t3-designer/geometry'
import { pointInEditorPolygon } from '@t3-designer/scene-schema'
import { SITE_BUILDINGS, type BuildingFootprint, type SitePoint } from '../data/building-site.ts'
import { siteRandom } from '../lib/site-trees.ts'
import { neighborFinish, reverseFacadeEdges, roofGeometry, roofRise } from './site-geometry.ts'

type Point = [number, number, number]
type Detail = 'near' | 'standard' | 'distant'

const beyondTrim = ([x, z]: SitePoint) => x * x + z * z >= 190 * 190

function detailLevel({ footprint, holes }: BuildingFootprint, includeWalls: boolean): Detail {
  if (footprint.some(([x, z]) => Math.hypot(x, z) < 52)) return 'near'
  if (includeWalls && footprint.every(beyondTrim) && (holes ?? []).every(ring => ring.every(beyondTrim))) return 'distant'
  return 'standard'
}

// Each quad owns its normals at hard edges. Share its four vertices across
// both triangles, keeping one draw call per finish for the whole site.
class Batch {
  positions: number[] = []
  indices: number[] = []
  colors: number[] = []
  uv: number[] = []
  rooms: number[] = []
  tint = new Color()

  quad(a: Point, b: Point, c: Point, d: Point, color?: string) {
    const n = this.positions.length / 3
    this.positions.push(...a, ...b, ...c, ...d)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    if (!color) return
    this.tint.set(color)
    for (let i = 0; i < 4; i++) this.colors.push(this.tint.r, this.tint.g, this.tint.b)
  }

  finish() {
    const mesh = new BufferGeometry()
    mesh.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    if (this.indices.length) mesh.setIndex(this.indices)
    if (this.colors.length) mesh.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    if (this.uv.length) mesh.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    if (this.rooms.length) mesh.setAttribute('roomStyle', new Float32BufferAttribute(this.rooms, 4))
    mesh.computeVertexNormals()
    return mesh
  }
}

// Local +X follows the facade, +Y points up and +Z projects outward.
function facade(batch: Batch, [x, z]: SitePoint, dx: number, dz: number) {
  function at(u: number, y: number, out: number): Point {
    return [x + u * dx - out * dz, y, z + u * dz + out * dx]
  }
  function panel(center: number, y: number, w: number, h: number, out: number, color: string) {
    const a = center - w / 2, b = center + w / 2
    batch.quad(at(a, y, out), at(b, y, out), at(b, y + h, out), at(a, y + h, out), color)
  }
  function ledge(center: number, y: number, w: number, h: number, out: number, color: string, back = 0) {
    const a = center - w / 2, b = center + w / 2
    const front = [at(a, y, out), at(b, y, out), at(b, y + h, out), at(a, y + h, out)]
    const rear = [at(a, y, back), at(b, y, back), at(b, y + h, back), at(a, y + h, back)]
    batch.quad(front[0], front[1], front[2], front[3], color)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      batch.quad(front[j], front[i], rear[i], rear[j], color)
    }
    if (back !== 0) batch.quad(rear[3], rear[2], rear[1], rear[0], color)
  }
  return { at, panel, ledge, quad: batch.quad.bind(batch) }
}

// The two garage runs face a common aisle parallel to the long wall of
// the apartment building. Surveyed front edges can have extra vertices.
function garageFront(ring: SitePoint[]) {
  const { ridgeAxis: [dx, dz] } = roofRidgeFrame(SITE_BUILDINGS.find(b => b.isTarget)!)
  const depth = ([x, z]: SitePoint) => z * dx - x * dz
  const across = ([x, z]: SitePoint) => x * dx + z * dz
  const lo = Math.min(...ring.map(depth)), hi = Math.max(...ring.map(depth))
  const firstRow = lo > 12 && hi < 19, secondRow = lo > 25 && hi < 33
  if ((!firstRow && !secondRow) || hi - lo < 5) return
  const sign = firstRow ? 1 : -1
  const setback = (point: SitePoint) => firstRow ? hi - depth(point) : depth(point) - lo
  const front = ring.filter(p => setback(p) < .35).sort((a, b) => sign * (across(a) - across(b)))
  if (front.length < 2) return
  const a = front[0], b = front[front.length - 1]
  const span = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (span < 2.2) return
  return { a, b, span, setback }
}

type Finish = 'cinema' | 'terraces' | NonNullable<ReturnType<typeof garageFront>>

function localFinish(building: BuildingFootprint): Finish | undefined {
  const area = polygonArea(building.footprint)
  if (building.holes?.length && area > 5000) return 'cinema'
  if (area > 750 && building.footprint.length > 20 && building.height > 9) return 'terraces'
  if (building.floors === 1 && building.height < 4.5 && building.roofHeight <= .4 && area > 12 && area < 36)
    return garageFront(building.footprint)
}

function garageDoors(details: Batch, front: Exclude<Finish, string>, base: number, top: number) {
  const { a, b, span } = front
  const { panel, ledge } = facade(details, a, (b[0] - a[0]) / span, (b[1] - a[1]) / span)
  const count = span > 4 ? 2 : 1, pitch = span / count, w = Math.min(2.48, pitch - .26)
  ledge(span / 2, top - .13, span, .19, .22, '#636a6c')
  for (let i = 0; i < count; i++) {
    const center = (i + .5) * pitch
    panel(center, base, w + .16, 2.29, .11, '#494d4d')
    panel(center, base + .05, w, 2.16, .14, '#e2e0d6')
    for (let n = 1; n < 6; n++) panel(center, base + .05 + n * .36, w, .032, .15, '#8e8f89')
    panel(center, base + .92, .23, .065, .16, '#414443')
  }
}

function rooftopPlant(building: BuildingFootprint, details: Batch, y: number, cinema: boolean) {
  const { ridgeAxis: [dx, dz] } = roofRidgeFrame(building)
  const { ledge, at } = facade(details, polygonCentroid(building.footprint), dx, dz)
  // Offsets are measured in the roof frame. Keep equipment clear of the
  // courtyard void and stepped setbacks, independent of footprint winding.
  const fits = (x: number, z: number, w: number, d: number) =>
    [-1, 0, 1].every(i => [-1, 0, 1].every(j => {
      const [u, , v] = at(x + w * i / 2, 0, z + d * j / 2)
      const p: SitePoint = [u, v]
      return pointInEditorPolygon(p, building.footprint) && !building.holes?.some(h => pointInEditorPolygon(p, h))
    }))
  if (cinema && fits(12, -5, 48, 47)) {
    ledge(12, y, 48, .09, 18.5, '#907968', -28.5)
    for (let x = -10; x < 36; x += 3) ledge(x, y + .09, .08, .04, 18.5, '#756554', -28.5)
  }
  const vents = cinema ? [[-17, -15], [-17, 7], [3, -18], [3, 5], [26, 6], [46, 14]] : [[11, 6], [-8, -8], [-7, 5]]
  const width = cinema ? 5.2 : 2.15, halfDepth = cinema ? 1.55 : .8, height = cinema ? 1.65 : .92
  for (const [x, z] of vents) {
    if (!fits(x, z, width + .6, 2 * halfDepth + .6)) continue
    ledge(x, y, width + .42, .24, z + halfDepth + .2, '#4d5152', z - halfDepth - .2)
    ledge(x, y + .24, width, height, z + halfDepth, '#939a99', z - halfDepth)
    ledge(x, y + height + .24, width + .12, .09, z + halfDepth + .06, '#d3d5ce', z - halfDepth - .06)
    for (const side of [-1, 1]) ledge(x + side * width / 4, y + height + .33,
      width * .33, .05, z + halfDepth * .58, '#52585a', z - halfDepth * .58)
  }
}

function roofDetails(building: BuildingFootprint, base: number, details: Batch, tiles: Batch, random: () => number, detail: Detail, finish?: Finish) {
  const { ridgeAxis: [dx, dz], ridgeOffsetM, halfSpanM } = roofRidgeFrame(building)
  const rise = roofRise(building)
  const roof = roofGeometry(building)
  const points = roof.getAttribute('position'), rgb = roof.getAttribute('color'), normals = roof.getAttribute('normal')
  const incline = Math.hypot(1, rise / halfSpanM)
  const tint = finish && new Color(finish === 'cinema' ? '#bfc1bd' : finish === 'terraces' ? '#cbbb9d' : '#969c9d')
  for (let i = 0; i < points.count; i++) {
    // Separate the pitched surface from the vertical plaster gables. Keep
    // both in the same frame and at the same height as the physical roof.
    const slope = normals.getY(i) > 0
    const batch = slope ? tiles : details
    const x = points.getX(i), z = points.getZ(i)
    const n = batch.positions.length / 3
    const shedRise = typeof finish === 'object' && points.getY(i) > building.height + .01
      ? finish.setback([x, z]) * .044 : 0
    batch.positions.push(x, base + points.getY(i) + shedRise, z)
    if (tint) batch.colors.push(tint.r, tint.g, tint.b)
    else batch.colors.push(rgb.getX(i), rgb.getY(i), rgb.getZ(i))
    if (slope) {
      // 16 staggered courses of slate or four folded zinc sheets per repeat.
      const along = x * dx + z * dz, across = z * dx - x * dz - ridgeOffsetM
      batch.uv.push(along / (rise ? 3.84 : 2.4), rise ? Math.abs(across) * incline / 2.56 : across / 4)
    } else batch.indices.push(n)
  }
  roof.dispose()
  if (detail === 'distant' || !rise || halfSpanM < 2) return
  // Concave plans can have disjoint ridge segments. Use only intersections
  // inside the footprint and verify the whole chimney base before adding it.
  const ends: number[] = []
  const ring = building.footprint
  ring.forEach(([x, z], i) => {
    const [ex, ez] = ring[(i + 1) % ring.length]
    const a = z * dx - x * dz - ridgeOffsetM, b = ez * dx - ex * dz - ridgeOffsetM
    if ((a > 0) === (b > 0)) return
    const t = a / (a - b)
    ends.push((x + t * (ex - x)) * dx + (z + t * (ez - z)) * dz)
  })
  ends.sort((a, b) => a - b)
  const { at, ledge } = facade(details, [-dz * ridgeOffsetM, dx * ridgeOffsetM], dx, dz)
  const ridgeY = base + building.height + rise
  for (let i = 1; i < ends.length; i += 2) {
    const start = ends[i - 1], span = ends[i] - start
    if (span < .5) continue
    ledge(start + span / 2, ridgeY - .045, span, .105, .11, '#696d70', -.11)
    if (span < 5 || rise < 1.4 || random() < .2) continue
    const center = start + span * (random() < .5 ? .19 : .81)
    const fits = [-.52, .52].every(u => [-.4, .4].every(v => {
      const [x, , z] = at(center + u, 0, v)
      return pointInEditorPolygon([x, z], ring)
    }))
    if (!fits) continue
    const height = .76 + .48 * random()
    const flashing = .31 * rise / halfSpanM + .03
    ledge(center, ridgeY - flashing, .9, flashing + .13, .31, '#575e60', -.31)
    ledge(center, ridgeY + .13, .78, height - .13, .25, random() < .6 ? '#c1af94' : '#9a6851', -.25)
    ledge(center, ridgeY + height, .9, .1, .31, '#736e68', -.31)
    for (const offset of [-.18, .18]) {
      ledge(center + offset, ridgeY + height + .1, .185, .24, .093, '#a35f44', -.093)
      ledge(center + offset, ridgeY + height + .34, .21, .055, .105, '#563c31', -.105)
    }
  }
}

function openings(wall: ReturnType<typeof facade>, glass: Batch, center: number, y: number, width: number, height: number,
  random: () => number, detail: Detail, shutters: boolean) {
  const { at, panel, ledge } = wall
  const left = center - width / 2, right = center + width / 2, top = y + height
  const trim = '#e5ddd0'
  // Light stone surround, shaded reveals and a projecting sill. The glass
  // remains just outside the original mass, behind the raised masonry.
  if (detail === 'near') {
    for (const edge of [left, right]) {
      const sign = edge === left ? -1 : 1
      panel(edge + sign * .065, y, .13, height, .125, trim)
      const inset = edge - sign * .035
      const a = at(edge, y, .125), b = at(edge, top, .125)
      const c = at(inset, top, .04), d = at(inset, y, .04)
      if (sign === -1) wall.quad(a, d, c, b, '#918d82')
      else wall.quad(a, b, c, d, '#918d82')
    }
    ledge(center, top, width + .26, .12, .125, trim)
    panel(center, y - .21, width + .32, .13, .016, '#aa9e8c')
    ledge(center, y - .1, width + .36, .1, .215, '#c6bca9')
  } else if (detail === 'standard') {
    panel(center, y - .08, width + .19, height + .18, .024, trim)
    panel(center, y - .12, width + .3, .09, .09, '#aba290')
  }
  const out = detail === 'near' ? .04 : .06
  glass.quad(at(left, y, out), at(right, y, out), at(right, top, out), at(left, top, out))
  glass.uv.push(0, 0, 1, 0, 1, 1, 0, 1)
  const light = random() < .33 ? .35 + random() * .76 : 0
  const warmth = random(), curtain = random(), blind = !shutters && random() < .22 ? .18 + .82 * random() : 0
  for (let j = 0; j < 4; j++) glass.rooms.push(light, warmth, curtain, blind)
  if (shutters) for (const side of [-1, 1]) {
    const u = center + side * (width / 2 + .375)
    panel(u, y, .43, height, .065, '#4d6565')
    panel(u, y + .09, .32, height - .18, .09, '#657d79')
    panel(u, y + height * .44, .36, .06, .115, '#445452')
  }
}

function cinemaWall(wall: ReturnType<typeof facade>, length: number, base: number, top: number) {
  const { panel, ledge } = wall
  const center = length / 2
  panel(center, base, length, top - base, .025, '#9d9990')
  panel(center, base, length, 2.7, .04, '#5e5b55')
  for (let x = 1.65; x < length; x += 1.65) panel(x, base + 2.7, .048, top - base - 2.7, .044, '#686661')
  ledge(center, top - .38, length, .81, .14, '#41484b', -.21)
  if (length < 15) return
  panel(center, base, 2.22, 2.44, .068, '#383e40')
  for (const sign of [-1, 1]) panel(center + sign * .52, base + .035, .98, 2.29, .078, '#555c5c')
  ledge(center, base + 2.5, 2.68, .14, .92, '#4f5659')
}

function terraceWall(wall: ReturnType<typeof facade>, windows: Batch, length: number, base: number, top: number, random: () => number) {
  const { panel, ledge } = wall
  const center = length / 2, step = (top - base) / 4
  panel(center, base, length, top - base, .012, '#dfd6bf')
  ledge(center, top - .1, length, .55, .1, '#d6c6a9', -.17)
  if (length < 4) return
  const bays = Math.max(1, Math.round(length / 4.7)), pitch = (length - .9) / bays
  for (let floor = 0; floor < 4; floor++) {
    const y = base + floor * step
    panel(center, y + .24, length - .8, step - .42, .032, '#353b3c')
    for (let i = 0; i < bays; i++) {
      const x = .45 + (i + .5) * pitch
      openings(wall, windows, x, y + .31, pitch * .71, step - .62, random, 'distant', false)
      if (!floor) continue
      ledge(x, y + .08, pitch - .025, .19, 1.14, '#d7cdb9')
      ledge(x, y + .27, pitch - .07, .79, 1.07, '#536066', .99)
      ledge(x, y + 1.09, pitch, .065, 1.09, '#343a3b', .97)
      for (const side of [-1, 1]) ledge(x + side * (pitch / 2 - .06), y + .25, .085, .88, 1.07, '#444a48')
    }
  }
}

/** Fixed presentation batches. The detail level depends on distance from the
 * apartment, so camera motion and time changes never rebuild this geometry. */
export function neighborGeometry(buildings: BuildingFootprint[], flatDatum: boolean, includeWalls = false, local = false) {
  const details = new Batch(), windows = new Batch(), slate = new Batch(), zinc = new Batch()
  for (const building of buildings) {
    if (building.isTarget) continue
    const base = flatDatum ? 0 : building.groundOffset
    const top = base + building.height
    const ring = building.footprint
    const random = siteRandom(Math.round(ring[0][0] * 157 + ring[0][1] * 617))
    const finish = local && !includeWalls ? localFinish(building) : undefined
    const roof = finish ? { ...building, roofHeight: 0 } : building
    const rise = roofRise(roof)
    const detail = detailLevel(building, includeWalls)
    const near = detail === 'near', trim = detail !== 'distant'
    if (top + rise > 0) roofDetails(roof, base, details, rise ? slate : zinc, random, detail, finish)
    if (typeof finish === 'object') {
      garageDoors(details, finish, base, top)
      continue
    }
    if (finish) rooftopPlant(building, details, top + .08, finish === 'cinema')
    const reverse = reverseFacadeEdges(ring)
    // The outer district has no solar or picking volumes. Batch its shell
    // with the trim instead of mounting an extrusion for each building.
    if (includeWalls) {
      const { plaster } = neighborFinish(building)
      for (const outline of [ring, ...(building.holes ?? [])]) {
        const flip = reverseFacadeEdges(outline) === (outline === ring)
        outline.forEach((start, index) => {
          const end = outline[(index + 1) % outline.length]
          const [[x, z], [u, v]] = flip ? [end, start] : [start, end]
          details.quad([x, -.05, z], [u, -.05, v], [u, top, v], [x, top, z], plaster)
        })
      }
    }
    const floors = Math.min(20, Math.max(1, building.floors || Math.round(building.height / 3)))
    const storey = building.height / floors
    const annex = building.height < 4.5 && floors === 1
    const paintedShutters = near && random() < .36
    const gable = trim && rise > 1.8 ? roofRidgeFrame(building) : null
    ring.forEach((start, edge) => {
      const end = ring[(edge + 1) % ring.length]
      const [[x, z], [x2, z2]] = reverse ? [end, start] : [start, end]
      const length = Math.hypot(x2 - x, z2 - z)
      if (length < .01) return
      const dx = (x2 - x) / length, dz = (z2 - z) / length
      const wall = facade(details, [x, z], dx, dz)
      if (finish === 'cinema') return cinemaWall(wall, length, base, top)
      if (finish === 'terraces') return terraceWall(wall, windows, length, base, top, random)
      const { panel, ledge } = wall
      if (trim && base > 0) panel(length / 2, -.04, length, base + .04, 0, '#9d9688')
      if (top < 1) return
      const plinth = Math.max(0, base)
      if (trim) {
        panel(length / 2, plinth, length, .36, .02, '#a29989')
        panel(length / 2, top - .24, length, .24, .024, '#a99d8e')
      }
      if (near && !annex) {
        ledge(length / 2, top - .14, length, .14, .16, '#d7cdbb')
        if (length > 5) ledge(.24, plinth, .092, top - plinth - .14, .15, '#767671', .055)
        if (length > 4 && storey >= 2.6) for (let f = 1; f < floors; f++) {
          const y = base + f * storey
          if (y > 0) panel(length / 2, y, length, .087, .055, '#e1d6c3')
        }
      } else if (trim) panel(length / 2, top - .14, length, .14, .06, '#77736e')
      if (length < 2.45 || storey < 1.9) return
      if (annex) {
        if (trim && length < 4.6 && top > 1.8) {
          const w = Math.min(2.42, length - .35), h = Math.min(2.12, top - .25)
          panel(length / 2, 0, w, h, .04, '#504e49')
          panel(length / 2, 0, w - .15, h - .1, .06, '#878b84')
          for (let i = 1; i < 6; i++) panel(length / 2, h * i / 6, w - .15, .035, .08, '#656966')
        }
        return
      }
      if (gable && gable.halfSpanM > 2.5) {
        const { ridgeAxis: axis, ridgeOffsetM, halfSpanM } = gable
        const slope = axis[0] * dz - axis[1] * dx
        const ridge = Math.abs(slope) < .001 ? -1 : (ridgeOffsetM - axis[0] * z + axis[1] * x) / slope
        const center = Math.max(.85, Math.min(length - .85, ridge))
        const span = (Math.abs(center - ridge) + .5) * Math.abs(slope)
        if (ridge >= 0 && ridge < length && rise * (1 - span / halfSpanM) > 1.36) {
          panel(center, top + .38, 1, .84, .04, '#f2eddf')
          panel(center, top + .48, .8, .64, .06, '#535c63')
          for (let i = 1; i < 5; i++) panel(center, top + .48 + i * .12, .8, .05, .08, '#909692')
        }
      }
      const count = Math.min(40, Math.max(1, Math.floor(length / 2.8)))
      const width = Math.min(1.3, length / count * .44)
      for (let column = 0; column < count; column++) {
        const center = length * (column + .5) / count
        for (let floor = 0; floor < floors; floor++) {
          const y = base + (floor + .25) * storey, height = Math.min(1.55, storey * .54)
          if (y < 0) continue
          openings(wall, windows, center, y, width, height, random, detail, paintedShutters && length / count > 3.1)
        }
      }
    })
  }
  return { details: details.finish(), windows: windows.finish(), slate: slate.finish(), zinc: zinc.finish() }
}
