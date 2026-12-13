import { ExtrudeGeometry, Path, Shape } from 'three'

// Coordinates in the fixture's frame, with +Z facing the room. Both the
// worktop and the shallow shelf use the same eased edges and strip spacing.
function oakBoard(left: number, right: number, back: number, front: number, basin?: number) {
  const outline = new Shape()
  outline.moveTo(left, -back)
  outline.lineTo(right, -back)
  outline.lineTo(right, -front)
  outline.lineTo(left, -front)
  outline.closePath()
  if (basin !== undefined) {
    // The existing GLB has a 382 mm steel lip around a 357 mm aperture.
    const hole = new Path()
    hole.absarc(basin, 0, .18, 0, Math.PI * 2, false)
    outline.holes.push(hole)
  }
  const board = new ExtrudeGeometry(outline, {
    depth: .033, bevelSegments: 2, bevelSize: .0015, bevelThickness: .0015, curveSegments: 32,
  }).rotateX(-Math.PI / 2)
  const { position, uv } = board.attributes
  // Use 25 mm staves instead of the floor's 100 mm boards. Wrap the grain
  // down the front edge and keep the end grain visible at the short ends.
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    uv.setXY(i, (z + y) * 4, (x + y) * 2)
  }
  return board
}

export function vanityWorktop(basin?: number) {
  // The slab clears the 850 mm appliance and sits 1.5 mm above the
  // original GLB countertop, below the raised steel rim and mixer.
  return oakBoard((basin ?? 0) - .302, .316, -.308, .305, basin).translate(0, .852, 0)
}

export function mirrorCanopy() {
  return oakBoard(-.605, .605, -.019, .19).translate(0, 1.002, 0)
}
