import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector2 } from 'three'
import { Parts, type XYZ } from './parts.ts'

/** The high shoulder and the low point sit on opposite sides. Use the same
 * clockwise outline for the silvering, the polished edge and the LED channel. */
export function mirrorOutline(width: number, height: number) {
  const w = Math.min(width * .82, height * 1.12), h = w * .66
  const shape = new Shape()
  shape.moveTo(-.5 * w, .075 * h)
  shape.bezierCurveTo(-.5 * w, .35 * h, -.14 * w, .5 * h, .16 * w, .5 * h)
  shape.bezierCurveTo(.375 * w, .5 * h, .5 * w, .41 * h, .5 * w, .21 * h)
  shape.bezierCurveTo(.5 * w, -.065 * h, .15 * w, -.5 * h, -.115 * w, -.5 * h)
  shape.bezierCurveTo(-.32 * w, -.5 * h, -.5 * w, -.165 * h, -.5 * w, .075 * h)
  return shape
}

export const mirrorCentre = (height: number) => height * .56
export const mirrorSegments = 24

// The fitted slot starts 22 mm from the substrate, the tile face is at
// 12.5 mm. Keep the wash just above the glaze and behind the bevel.
const wall = -.0095

export function backlitMirrorParts([width, height, depth]: XYZ) {
  const parts = new Parts(), profile = mirrorOutline(width, height)
  const y = mirrorCentre(height), front = depth / 2
  const pane = new ExtrudeGeometry(profile, {
    curveSegments: mirrorSegments, depth: .004, bevelThickness: .001, bevelSize: .0015, bevelSegments: 2,
  })
  parts.add(pane.translate(0, y, front - .005), '#d5dedb', 'chrome')
  const backing = new ExtrudeGeometry(profile, {
    curveSegments: mirrorSegments, depth: front - .006 - wall, bevelEnabled: false,
  })
  parts.add(backing.scale(.94, .94, 1).translate(0, y, wall), '#e6e2d7', 'enamel')
  return parts
}

/** Bake the strip's short-range spill onto a contour following the tiled
 * wall. The existing switchable fixture light handles the room at large. */
export function mirrorWash(width: number, height: number) {
  const points = mirrorOutline(width, height).getPoints(mirrorSegments).slice(0, -1)
  const n = points.length, positions: number[] = [], colors: number[] = [], indices: number[] = []
  const y = mirrorCentre(height), reach = Math.min(.11, width * .089)
  const offsets = [-.035, -.015, 0, .009, .02, .035, .055, .08, reach].filter(d => d <= reach)
  const falloff = (d: number) => 1 / (1 + (Math.max(0, d + .006) / .025) ** 2)
  const end = falloff(reach)
  for (let i = 0; i < n; i++) {
    const tangent = new Vector2().subVectors(points[(i + 1) % n], points[(i + n - 1) % n]).normalize()
    const start = i * offsets.length, next = (i + 1) % n * offsets.length
    for (const [j, d] of offsets.entries()) {
      positions.push(points[i].x - tangent.y * d, y + points[i].y + tangent.x * d, wall + .001)
      colors.push(1, 1, 1, (falloff(d) - end) / (1 - end))
      if (j) indices.push(start + j - 1, next + j - 1, start + j, start + j, next + j - 1, next + j)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  return geometry
}
