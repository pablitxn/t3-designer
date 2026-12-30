import { ExtrudeGeometry, LatheGeometry, Path, Shape, TorusGeometry, Vector2 } from 'three'
import { vanityFaceInset } from '../../lib/fixture-sizing.ts'
import { chrome, Parts, shadow, white, type XYZ } from './parts.ts'

const porcelain = '#f2f1e9', walnut = '#b48d74'
const sinkTop = .91

function ring(parts: Parts, x: number, y: number, z: number, radius: number, section: number) {
  parts.add(new TorusGeometry(radius, section, 6, 48).rotateX(-Math.PI / 2).translate(x, y, z), chrome, 'chrome')
}

/** Keep the bevel inside the fitted envelope of both bays. */
export function vanityTop(parts: Parts, size: XYZ, bottom: number, extension: number, terrazzo = false) {
  const [w, , d] = size, h = sinkTop - bottom
  const bevel = .0018
  const side = w / 2 - bevel, front = d / 2 - bevel, r = Math.min(.181, w * .34, d * .36)
  const slab = new Shape()
  slab.moveTo(-side, front)
  slab.lineTo(side + extension, front)
  slab.lineTo(side + extension, -front)
  slab.lineTo(-side + .035, -front)
  slab.quadraticCurveTo(-side, -front, -side, -front + .035)
  slab.closePath()
  const hole = new Path()
  hole.absarc(0, -.024, r, 0, Math.PI * 2, true)
  slab.holes.push(hole)
  parts.add(new ExtrudeGeometry(slab, { depth: .03, bevelThickness: .002, bevelSize: bevel, bevelSegments: 2, curveSegments: 28 })
    .rotateX(-Math.PI / 2).translate(0, h - .032, 0), terrazzo ? '#ffffff' : walnut, terrazzo ? 'terrazzo' : 'timber')
}

export function vanity(parts: Parts, [w, , d]: XYZ, bottom: number) {
  const h = sinkTop - bottom, side = w / 2, front = d / 2, r = Math.min(.181, w * .34, d * .36)
  // Rolled rim and a genuinely hollow, spun basin.
  const bowl = new LatheGeometry([
    [r + .009, .0005], [r + .009, .002], [r, .005], [r - .004, .003], [r - .008, -.028],
    [r * .88, -.078], [r * .72, -.116], [r * .52, -.138], [.052, -.148], [.021, -.15],
  ].map(([x, y]) => new Vector2(x, y)), 56)
  parts.add(bowl.translate(0, h, .024), '#e0dedb', 'satin')
  ring(parts, 0, h - .146, .024, .023, .004)
  parts.rod([0, h - .152, .024], [0, h - .145, .024], .0195, shadow)
  for (const k of [-1, 0, 1]) parts.rod([k * .008, h - .144, .008], [k * .008, h - .144, .04], .0012, chrome, 'satin')
  const overflow = .024 - r + .02
  parts.rod([0, h - .046, overflow - .005], [0, h - .046, overflow], .015, chrome, 'chrome', 24)
  parts.rod([0, h - .046, overflow], [0, h - .046, overflow + .001], .011, shadow, 'satin', 24)
  parts.rod([-.012, h - .046, overflow + .002], [.012, h - .046, overflow + .002], .0018, chrome, 'chrome')
  parts.rod([0, h - .058, overflow + .002], [0, h - .034, overflow + .002], .0018, chrome, 'chrome')
  const tap = -front + .052
  parts.rod([0, h, tap], [0, h + .006, tap], .03, chrome, 'chrome', 24)
  parts.rod([0, h + .006, tap], [0, h + .096, tap], .022, chrome, 'chrome', 24)
  parts.curve([[0, h + .07, tap], [0, h + .082, tap + .039], [0, h + .085, tap + .08], [0, h + .076, tap + .126]], .012, chrome, 'chrome')
  parts.rod([0, h + .078, tap + .122], [0, h + .065, tap + .122], .012, chrome, 'satin')
  parts.rod([0, h + .065, tap + .122], [0, h + .064, tap + .122], .01, shadow, 'satin')
  parts.box([0, h + .100, tap + .023], [.036, .01, .083], chrome, 'chrome', .004)
  parts.rod([.092, h, tap], [.092, h + .035, tap], .012, chrome, 'chrome')
  parts.ball([.092, h + .036, tap], [.016, .006, .016], chrome, 'chrome')

  const cabinetH = h - .037, face = front - vanityFaceInset
  parts.box([0, (cabinetH - .15) / 2, -.03], [w - .027, cabinetH - .15, d - .06], '#d6d4cb')
  for (const sign of [-1, 1]) parts.box([sign * (side - .019), cabinetH - .075, -.026], [.016, .15, d - .055], white)
  for (const sign of [-1, 1]) {
    const x = sign * (side - .012) / 2, panel = side - .018
    parts.box([x, cabinetH / 2, face], [panel, cabinetH, .02], porcelain, 'enamel', .003)
    for (let i = 1; i < 10; i++) {
      parts.box([x + (i / 10 - .5) * panel, cabinetH / 2, face + .0102], [.0014, cabinetH - .007, .001], '#c3c0b9')
    }
    const y = cabinetH - .057, metal = '#68533c'
    parts.pipe([[x - .034, y, face + .01], [x - .034, y, face + .034],
      [x + .034, y, face + .034], [x + .034, y, face + .01]], .0045, metal, 'satin', .006)
    for (const dx of [-.034, .034]) parts.rod([x + dx, y, face + .01], [x + dx, y, face + .014], .008, metal, 'satin')
  }
}

export function tray(parts: Parts, [w, h, d]: XYZ) {
  const x = w / 2, z = d / 2, floor = h - .034
  const tile = .009
  parts.box([0, floor / 2, -tile / 2], [w, floor, d - tile], porcelain, 'enamel', .009)
  for (const side of [-1, 1]) {
    parts.box([side * (x - .019), h - .019, 0], [.038, .038, d], white, 'enamel', .009)
    parts.box([0, h - .019, side * (z - .019)], [w - .068, .038, .038], white, 'enamel', .009)
  }
  for (let i = 0; i < 5; i++) {
    parts.box([(i - 2) * w / 5, floor / 2, z - tile / 2], [w / 5 - .0025, floor - .004, tile], white, 'glaze')
  }
  const drainX = -x + .144, drainZ = -z + .142
  parts.rod([drainX, floor, drainZ], [drainX, floor + .002, drainZ], .051, '#888781', 'satin', 36)
  ring(parts, drainX, floor + .003, drainZ, .047, .004)
  parts.rod([drainX, floor + .002, drainZ], [drainX, floor + .003, drainZ], .022, '#342f29', 'satin', 24)
  // Space the two legs independently so rectangular trays keep the raised
  // ribs on the flat surface between the drain and the inside of the rim.
  for (let i = 0; i < 10; i++) {
    const across = -x + .088 + i * (w - .28) / 9
    const along = -z + .28 + i * (d - .39) / 9, y = floor + .0005
    parts.pipe([[across, y, z - .07], [across, y, along],
      [across + .083, y, along - .083], [x - .068, y, along - .083]], .004, porcelain, 'enamel', .021)
  }
}

export function glassScreen(parts: Parts, [w, h, d]: XYZ, cutaway: boolean) {
  const pitch = w / 2
  const rows = Math.max(2, Math.round((h - .97) / pitch))
  const base = h - rows * pitch, blockH = (h - base) / rows
  const tile = .005
  parts.box([0, base / 2, 0], [w, base, d - 2 * tile], '#e3e1d7')
  for (let col = 0; col < 2; col++) {
    for (let row = 0; row < 5; row++) {
      const cy = (row + .5) * base / 5
      for (const side of [-1, 1]) parts.box([(col - .5) * pitch, cy, side * (d - tile) / 2], [pitch - .002, base / 5 - .002, tile], porcelain, 'glaze')
    }
  }
  if (cutaway) return
  // The glass diffuses light from the mirror strip. Only the opaque base
  // should cast a hard shadow across the entire shower.
  for (const x of [-w / 2 + .003, 0, w / 2 - .003]) parts.box([x, (h + base) / 2, 0], [x ? .006 : .012, h - base, d], white, 'joint')
  for (let row = 0; row <= rows; row++) {
    const y = base + row * blockH
    const cap = row === rows
    parts.box([0, y - (cap ? .003 : 0), 0], [w, cap ? .006 : .012, d], white, 'joint')
    if (row === rows) break
    for (const x of [-pitch / 2, pitch / 2]) {
      const cy = y + blockH / 2
      parts.box([x, cy, 0], [pitch - .012, blockH - .013, d * .94], '#c5d6ce', 'glass', .016)
      // Pressed glass has a thick, darker perimeter and a recessed centre.
      for (const side of [-1, 1]) {
        parts.box([x + side * (pitch / 2 - .014), cy, 0], [.014, blockH - .018, d], '#aabeb8', 'glass', .006)
        parts.box([x, cy + side * (blockH / 2 - .014), 0], [pitch - .041, .014, d], '#cbd3c8', 'glass', .006)
      }
    }
  }
}

export function towelWarmer(parts: Parts, [w, h, d]: XYZ) {
  const x = w / 2 - .016, z = d / 2 - .017
  for (const sign of [-1, 1]) {
    parts.rod([x * sign, 0, z], [x * sign, h, z], .016, white, 'enamel', 16)
    for (const m of [.08, h - .08]) parts.rod([x * sign, m, -d / 2], [x * sign, m, z], .016, porcelain, 'enamel')
  }
  for (const [first, count] of [[.06, 8], [.46, 6], [.805, 5]]) {
    for (let i = 0; i < count; i++) {
      const y = (first + i * .039) * h
      parts.rod([-x, y, z], [x, y, z], .0107, white, 'enamel')
    }
  }
  parts.rod([x, h, z], [x, h + .014, z], .008, chrome, 'satin')
}
