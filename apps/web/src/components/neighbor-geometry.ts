import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { roofRidgeFrame } from '@t3-designer/geometry'
import { pointInEditorPolygon } from '@t3-designer/scene-schema'
import type { BuildingFootprint, SitePoint } from '../data/building-site.ts'
import { siteRandom } from '../lib/site-trees.ts'
import { neighborFinish, reverseFacadeEdges, roofGeometry, roofRise } from './site-geometry.ts'

type Point = [number, number, number]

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

function roofDetails(building: BuildingFootprint, base: number, details: Batch, tiles: Batch, random: () => number) {
  const { ridgeAxis: [dx, dz], ridgeOffsetM, halfSpanM } = roofRidgeFrame(building)
  const rise = roofRise(building)
  const roof = roofGeometry(building)
  const points = roof.getAttribute('position'), rgb = roof.getAttribute('color'), normals = roof.getAttribute('normal')
  const incline = Math.hypot(1, rise / halfSpanM)
  for (let i = 0; i < points.count; i++) {
    // Separate the pitched surface from the vertical plaster gables. Keep
    // both in the same frame and at the same height as the physical roof.
    const slope = normals.getY(i) > 0
    const batch = slope ? tiles : details
    const x = points.getX(i), z = points.getZ(i)
    const n = batch.positions.length / 3
    batch.positions.push(x, base + points.getY(i), z)
    batch.colors.push(rgb.getX(i), rgb.getY(i), rgb.getZ(i))
    if (slope) {
      // 16 staggered courses of slate or four folded zinc sheets per repeat.
      const along = x * dx + z * dz, across = z * dx - x * dz - ridgeOffsetM
      batch.uv.push(along / (rise ? 3.84 : 2.4), rise ? Math.abs(across) * incline / 2.56 : across / 4)
    } else batch.indices.push(n)
  }
  roof.dispose()
  if (!rise || halfSpanM < 2) return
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
  random: () => number, near: boolean, shutters: boolean) {
  const { at, panel, ledge } = wall
  const left = center - width / 2, right = center + width / 2, top = y + height
  const trim = '#e5ddd0'
  // Light stone surround, shaded reveals and a projecting sill. The glass
  // remains just outside the original mass, behind the raised masonry.
  if (near) {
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
  } else {
    panel(center, y - .08, width + .19, height + .18, .024, trim)
    panel(center, y - .12, width + .3, .09, .09, '#aba290')
  }
  const out = near ? .04 : .06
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

/** Fixed presentation batches. The detail level depends on distance from the
 * apartment, so camera motion and time changes never rebuild this geometry. */
export function neighborGeometry(buildings: BuildingFootprint[], flatDatum: boolean, includeWalls = false) {
  const details = new Batch(), windows = new Batch(), slate = new Batch(), zinc = new Batch()
  for (const building of buildings) {
    if (building.isTarget) continue
    const base = flatDatum ? 0 : building.groundOffset
    const top = base + building.height
    const ring = building.footprint
    const random = siteRandom(Math.round(ring[0][0] * 157 + ring[0][1] * 617))
    const rise = roofRise(building)
    if (top + rise > 0) roofDetails(building, base, details, rise ? slate : zinc, random)
    const near = ring.some(([x, z]) => Math.hypot(x, z) < 52)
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
    const { ridgeAxis: axis, ridgeOffsetM, halfSpanM } = roofRidgeFrame(building)
    ring.forEach((start, edge) => {
      const end = ring[(edge + 1) % ring.length]
      const [[x, z], [x2, z2]] = reverse ? [end, start] : [start, end]
      const length = Math.hypot(x2 - x, z2 - z)
      if (length < .01) return
      const dx = (x2 - x) / length, dz = (z2 - z) / length
      const wall = facade(details, [x, z], dx, dz)
      const { panel, ledge } = wall
      if (base > 0) panel(length / 2, -.04, length, base + .04, 0, '#9d9688')
      if (top < 1) return
      const plinth = Math.max(0, base)
      panel(length / 2, plinth, length, .36, .02, '#a29989')
      panel(length / 2, top - .24, length, .24, .024, '#a99d8e')
      if (near && !annex) {
        ledge(length / 2, top - .14, length, .14, .16, '#d7cdbb')
        if (length > 5) ledge(.24, plinth, .092, top - plinth - .14, .15, '#767671', .055)
        if (length > 4 && storey >= 2.6) for (let f = 1; f < floors; f++) {
          const y = base + f * storey
          if (y > 0) panel(length / 2, y, length, .087, .055, '#e1d6c3')
        }
      } else panel(length / 2, top - .14, length, .14, .06, '#77736e')
      if (length < 2.45 || storey < 1.9) return
      if (annex) {
        if (length < 4.6 && top > 1.8) {
          const w = Math.min(2.42, length - .35), h = Math.min(2.12, top - .25)
          panel(length / 2, 0, w, h, .04, '#504e49')
          panel(length / 2, 0, w - .15, h - .1, .06, '#878b84')
          for (let i = 1; i < 6; i++) panel(length / 2, h * i / 6, w - .15, .035, .08, '#656966')
        }
        return
      }
      if (rise > 1.8 && halfSpanM > 2.5) {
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
          openings(wall, windows, center, y, width, height, random, near, paintedShutters && length / count > 3.1)
        }
      }
    })
  }
  return { details: details.finish(), windows: windows.finish(), slate: slate.finish(), zinc: zinc.finish() }
}
