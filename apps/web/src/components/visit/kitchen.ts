import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Path, Shape } from 'three'
import { chrome, Parts, shadow, type XYZ } from './parts.ts'

export const stone = '#575656', timber = '#eaca9d'

export function counterFinish(terrazzo: boolean): [string, 'terrazzo' | 'stone'] {
  return terrazzo ? ['#ffffff', 'terrazzo'] : [stone, 'stone']
}

type Front = 'paired' | 'left' | 'right'

function carcass(p: Parts, [w, , d]: XYZ, top: number, drawers: boolean, upper: boolean, recess = 0, front?: Front) {
  const toe = upper ? .002 : .091, face = d / 2 - .028
  const usable = top - toe
  if (!upper) p.box([0, toe / 2, -.035], [w - .01, toe, d - .07], '#8f6849', 'oak')
  p.box([0, toe + (usable - recess) / 2, -.025], [w - .003, usable - recess, d - .05], '#ab804e', 'oak')
  const rows = drawers ? 3 : 1, cols = drawers || front === 'left' || front === 'right' ? 1 : 2
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const px = w / cols, py = usable / rows, x = (i + .5 - cols / 2) * px, y = toe + (j + .5) * py
      const rim = Math.min(.058, py / 5, px / 5)
      p.box([x, y, face - .003], [px - .004, py - .005, .012], '#e5c595', 'oak')
      for (const sign of [-1, 1]) {
        p.box([x + sign * (px / 2 - rim / 2 - .002), y, face], [rim, py - .005, .017], timber, 'oak', .002)
        p.box([x, y + sign * (py / 2 - rim / 2 - .003), face], [px - rim * 2 - .004, rim, .017], timber, 'oak', .002)
      }
      const handleY = upper ? y - py * .5 + rim / 2 : y + py * .5 - rim / 2
      const length = Math.min(.165, px * .33)
      if (front === 'paired' || front === 'left') {
        const pull = front === 'left' ? (px - rim) / 2 : Math.sign(x) * rim / 2
        const anchor = y + (upper ? -1 : 1) * (py / 2 - rim)
        const end = anchor + (upper ? 1 : -1) * Math.min(.15, py / 2)
        p.pipe([[pull, anchor, face], [pull, anchor, face + .031], [pull, end, face + .031],
          [pull, end, face]], .005, '#ada9a0', 'satin', .008)
      } else {
        p.pipe([[x - length / 2, handleY, face], [x - length / 2, handleY, face + .033],
          [x + length / 2, handleY, face + .033], [x + length / 2, handleY, face]], .005, '#ada9a0', 'satin', .008)
      }
    }
  }
}

export function cabinet(p: Parts, size: XYZ, drawers: boolean, upper: boolean, terrazzo = false, front?: Front) {
  const [w, h, d] = size
  carcass(p, size, h - (upper ? 0 : .028), drawers, upper, 0, front)
  if (!upper) p.box([0, h - .014, 0], [w, .028, d], ...counterFinish(terrazzo), .003)
}

// Constant correspondence around the four radiused corners keeps the
// brushed bowl smooth through the rolled lip, taper and dished floor.
function bowl(p: Parts, x: number, y: number, z: number, width: number, depth: number) {
  const vertices: number[] = [], indices: number[] = []
  const loops = [[1, .003], [.974, .0045], [.94, -.003], [.89, -.025], [.81, -.137],
    [.76, -.151], [.67, -.156], [.32, -.16], [.07, -.164]]
  const steps = 7, count = 4 * (steps + 1)
  for (const [k, level] of loops) {
    const w = width * k / 2, d = depth * k / 2, r = Math.min(w, d) * Math.min(.93, .26 / k)
    for (let quadrant = 0; quadrant < 4; quadrant++) {
      for (let j = 0; j <= steps; j++) {
        const angle = (quadrant + j / steps) * Math.PI / 2
        vertices.push(x + (quadrant === 0 || quadrant === 3 ? w - r : r - w) + Math.cos(angle) * r,
          y + level, z + (quadrant < 2 ? d - r : r - d) + Math.sin(angle) * r)
      }
    }
  }
  for (let row = 1; row < loops.length; row++) {
    for (let i = 0; i < count; i++) {
      const a = (row - 1) * count + i, b = (row - 1) * count + (i + 1) % count
      indices.push(a, a + count, b, b, a + count, b + count)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  p.add(geo, '#e8e7e2', 'satin')
  p.rod([x, y - .167, z], [x, y - .16, z], .037, chrome, 'chrome', 32)
  p.rod([x, y - .16, z], [x, y - .159, z], .025, shadow, 'satin', 24)
  for (let i = -2; i <= 2; i++) p.rod([x + i * .008, y - .158, z - .02], [x + i * .008, y - .158, z + .02], .0016, chrome, 'chrome', 6)
}

function deck(width: number, depth: number, x: number, z: number, w: number, d: number, thickness: number) {
  const outline = new Shape()
  outline.moveTo(-width / 2, -depth / 2)
  outline.lineTo(width / 2, -depth / 2)
  outline.lineTo(width / 2, depth / 2)
  outline.lineTo(-width / 2, depth / 2)
  outline.closePath()
  // Follow the rolled lip so the opening stays hidden at all four corners.
  const cut = new Path(), radius = Math.min(w, d) * .13
  for (let i = 0; i < 4; i++) {
    const cx = x + (i === 0 || i === 3 ? 1 : -1) * (w / 2 - radius)
    const cy = -z + (i < 2 ? 1 : -1) * (d / 2 - radius)
    cut.absarc(cx, cy, radius, i * Math.PI / 2, (i + 1) * Math.PI / 2, false)
  }
  cut.closePath()
  outline.holes.push(cut)
  return new ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false }).rotateX(-Math.PI / 2)
}

export function sink(p: Parts, [w, h, d]: XYZ, inset: [number, number], terrazzo = false, shift?: number) {
  const offset = shift ?? 0
  const top = h * .90 / 1.05, [iw, id] = inset
  const x = offset + iw * .248, z = id * .068, bw = iw * .463, bd = id * .785
  // The door fronts run past the basin; the solid carcass stops below it.
  carcass(p, [w, top - .028, d], top - .028, false, false, .17, shift === undefined ? undefined : 'left')
  p.add(deck(w, d, x, z, bw, bd, .028).translate(0, top - .028, 0), ...counterFinish(terrazzo))
  p.add(deck(iw, id, x - offset, z, bw * .96, bd * .96, .003).translate(offset, top, 0), '#d2d3cb', 'satin')
  bowl(p, x, top, z, bw, bd)
  for (let i = 0; i < 7; i++) {
    p.box([offset - iw * .244, top + .004, id * (i - 3) * .118], [iw * .438, .006, .015], chrome, 'satin', .0028)
  }
  for (const sign of [-1, 1]) {
    p.box([offset, top + .004, sign * (id * .5 - .006)], [iw - .01, .005, .008], chrome, 'chrome', .002)
    p.box([offset + sign * (iw * .5 - .006), top + .004, 0], [.008, .005, id - .012], chrome, 'chrome', .002)
  }
  const neck = -id * .38
  p.rod([offset, top, neck], [offset, top + .012, neck], .029, chrome, 'chrome', 24)
  p.rod([offset, top + .01, neck], [offset, top + .116, neck], .02, chrome, 'chrome', 22)
  p.curve([[offset + .01, top + .07, neck], [offset + (x - offset) * .26, top + .114, neck + .027],
    [offset + (x - offset) * .73, top + .148, neck + .072], [x, top + .145, neck + .108], [x, top + .125, neck + .108]], .01, chrome, 'chrome')
  p.rod([x, top + .137, neck + .108], [x, top + .118, neck + .108], .0125, chrome, 'satin', 16)
  p.box([offset - .013, top + .12, neck], [.048, .012, .032], chrome, 'chrome', .005)
}
