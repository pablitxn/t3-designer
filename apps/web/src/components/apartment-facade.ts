import { wallLength, wallRotation } from '@t3-designer/geometry'
import { ExtrudeGeometry, Shape } from 'three'
import { siteToApartment, type Point3 } from '../data/apartment-placement.ts'
import { previewApartment, previewPlacement, previewSections } from '../data/demo-preview.ts'

export const apartmentSlab = .14
const { floorElevation, wallHeight } = previewPlacement

// The clipped band follows the courtyard, the slightly oblique street wall
// and its short return. The two cuts at constant apartment X are party walls.
const band = previewSections.apartmentBand
const panels = band.flatMap((from, i) => {
  const to = band[(i + 1) % band.length]
  const [x0, , z0] = siteToApartment([from[0], 0, from[1]])
  const [x1] = siteToApartment([to[0], 0, to[1]])
  if (Math.abs(x1 - x0) < 1e-6) return []
  const length = wallLength({ from, to })
  const angle = wallRotation({ from, to })
  const courtyard = z0 > previewPlacement.bounds.maxZ
  const openings = previewApartment.windows.flatMap(window => {
    const wall = previewApartment.walls.find(item => item.id === window.wallId)!
    // The plan walls and the building outline run in opposite directions.
    const direction = Math.sign(wall.to[0] - wall.from[0])
    if (direction !== (courtyard ? -1 : 1)) return []
    const x = wall.from[0] + direction * (window.offset + window.width / 2)
    const center = length * (x - x0) / (x1 - x0)
    const width = window.width * length / Math.abs(x1 - x0)
    if (center - width / 2 < 0 || center + width / 2 > length) return []
    return [{ center, width, height: window.height, sill: window.sillHeight }]
  })
  return [{ from, length, angle, courtyard, openings }]
})

function rectangle(x: number, y: number, width: number, height: number) {
  const shape = new Shape()
  shape.moveTo(x, y)
  shape.lineTo(x + width, y)
  shape.lineTo(x + width, y + height)
  shape.lineTo(x, y + height)
  shape.closePath()
  return shape
}

// Join the visible roof band at the ceiling datum. A thin render coat clears
// the flush courtyard wall. Deeper street reveals reach the inset bedrooms.
export function apartmentFacadeGeometry() {
  return panels.map(({ from, length, angle, courtyard, openings }) => {
    const shape = rectangle(0, -apartmentSlab, length, wallHeight + apartmentSlab)
    for (const { center, width, height, sill } of openings) shape.holes.push(rectangle(center - width / 2, sill, width, height))
    const depth = courtyard ? .04 : .14
    return new ExtrudeGeometry(shape, { depth, bevelEnabled: false })
      .translate(0, -wallHeight, (courtyard ? .012 : 0) - depth)
      .rotateY(angle).translate(from[0], 0, from[1])
  })
}

// Continue the neighboring window surrounds without drawing artificial
// panes, shutters or rails across the apartment's own windows and balcony.
export function apartmentFacadeTrim() {
  const frames: { position: Point3; scale: Point3; angle: number }[] = []
  const trim: typeof frames = []
  for (const { from, angle, openings } of panels) {
    const dx = Math.cos(angle), dz = -Math.sin(angle)
    const position = (u: number, y: number, offset: number): Point3 =>
      [from[0] + dx * u - dz * offset, floorElevation + y, from[1] + dz * u + dx * offset]
    for (const { center, width, height, sill } of openings) {
      for (const side of [-1, 1]) frames.push({
        position: position(center + side * (width / 2 + .05), sill + height / 2, .06),
        scale: [.1, height, .12], angle,
      })
      trim.push({ position: position(center, sill + height + .055, .115), scale: [width + .24, .11, .23], angle })
      if (sill > .05) trim.push({ position: position(center, sill - .045, .14), scale: [width + .3, .09, .28], angle })
    }
  }
  return { frames, trim }
}
