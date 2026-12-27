import { BoxGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three'
import type { Parts } from './parts.ts'

const ivory = '#f2ecde', brass = '#c9ae80'
// The return pipes run along the base of the wall and turn at the projection.
const stile = .052, header = .078, shelf = .038, plinth = .17, deck = plinth + shelf

/** Recesses share the room lighting. Use a denser vertex grid along the
 * returns to soften the contact of each back panel with its neighbours. */
function backing(parts: Parts, left: number, right: number, bottom: number, top: number, rear: number, radius = 0) {
  const width = right - left, height = top - bottom
  const panel = new BoxGeometry(width, height, .012, 6, 8)
  const pos = panel.getAttribute('position'), colors = []
  for (let i = 0; i < pos.count; i++) {
    const x = Math.sin(Math.PI * pos.getX(i) / width) * width / 2
    const y = Math.sin(Math.PI * pos.getY(i) / height) * height / 2
    pos.setXY(i, x, y)
    const edge = width / 2 - Math.abs(x), rise = Math.max(0, radius - edge)
    const arch = radius - Math.sqrt(Math.max(0, radius * radius - rise * rise))
    const head = Math.max(0, height / 2 - y - arch)
    const light = 1 - .21 * Math.exp(-edge * 16) - .32 * Math.exp(-head * 11) - .14 * Math.exp(-(height / 2 + y) * 20)
    colors.push(light, light, light)
  }
  panel.setAttribute('color', new Float32BufferAttribute(colors, 3))
  parts.add(panel.translate((left + right) / 2, (bottom + top) / 2, rear + .006), radius ? '#deccb6' : '#e3dcce')
}

/** A continuous plaster surround with two tangent quarters and a flat crown.
 * The right jamb continues behind the projection as the first deep divider. */
function surround(parts: Parts, left: number, end: number, height: number, rear: number, front: number, radius: number) {
  const start = left + stile, soffit = height - header, spring = soffit - radius
  const outline = new Shape()
  outline.moveTo(left, plinth)
  outline.lineTo(start, plinth)
  outline.lineTo(start, spring)
  outline.absarc(start + radius, spring, radius, Math.PI, Math.PI / 2, true)
  outline.lineTo(end - radius, soffit)
  outline.absarc(end - radius, spring, radius, Math.PI / 2, 0, true)
  outline.lineTo(end, plinth)
  outline.lineTo(end + stile, plinth)
  outline.lineTo(end + stile, height)
  outline.lineTo(left, height)
  outline.closePath()
  const bevel = .003
  parts.add(new ExtrudeGeometry(outline, {
    depth: front - rear - bevel * 2, curveSegments: 10,
    bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2,
  }).translate(0, 0, rear + bevel), ivory)
}

/** The left niche steps forward over a full-height projection. Every width
 * includes its end panels, and the common front sits on local +Z. */
export function wardrobe(parts: Parts, width: number, height: number, depth: number, nicheWidth: number,
  projectionDepth: number, cutaway: boolean) {
  const front = depth / 2, rear = -front, left = -width / 2, split = left + nicheWidth
  const nicheBack = rear + projectionDepth, radius = Math.min(.28, (nicheWidth - stile) * .32)
  const top = cutaway ? Math.min(height, .98) : height, loft = height - Math.min(.54, height * .21)
  const innerTop = cutaway ? top : top - header
  const count = Math.max(1, Math.round((width - nicheWidth) / .68))
  const pitch = (width - nicheWidth - stile) / count

  function upright(x: number, z: number, face: number, h = innerTop) {
    parts.box([x + stile / 2, (h + plinth) / 2, (face + z) / 2], [stile, h - plinth, face - z], ivory, 'paint', .002)
  }
  function bay(a: number, b: number, back: number, levels: number[], arch = false) {
    const x = (a + b) / 2, w = b - a
    parts.box([x, plinth / 2, front - .061], [w, plinth, .018], '#c1b6a3')
    let bottom = plinth
    for (const y of [deck, ...levels]) {
      if (y >= innerTop) break
      if (y !== deck) backing(parts, a, b, bottom, y - shelf, back)
      const face = front - (y === loft ? .003 : .012)
      parts.box([x, y - shelf / 2, (face + back) / 2], [w, shelf, face - back], ivory, 'paint', .002)
      bottom = y
    }
    backing(parts, a, b, bottom, innerTop, back, arch && !cutaway ? radius : 0)
  }

  for (let i = -1; i <= count; i++) {
    const x = i === -1 ? left : split + i * pitch
    const back = (i <= 0 ? nicheBack : rear) + .065
    parts.box([x + stile / 2, plinth / 2, (front + back) / 2], [stile, plinth, front - back], ivory, 'paint', .002)
  }
  if (cutaway) {
    upright(left, nicheBack, front)
    upright(split, rear, front)
  } else {
    surround(parts, left, split, height, nicheBack, front, radius)
    upright(split, rear, nicheBack, height)
    parts.box([(split + stile + width / 2) / 2, height - header / 2, 0],
      [width - nicheWidth - stile, header, depth], ivory, 'paint', .002)
  }
  bay(left + stile, split, nicheBack, [.56, 1.02], true)
  for (let i = 0; i < count; i++) {
    const start = split + i * pitch + stile, end = split + (i + 1) * pitch
    upright(end, rear, front)
    const folded = i === count - 1 && count > 1
    const levels = folded ? Array.from({ length: 5 }, (_, j) => deck + (loft - deck) * (j + 1) / 5) : [loft]
    bay(start, end, rear, levels)
    if (cutaway || folded) continue
    const y = loft - .145, z = .014
    parts.rod([start, y, z], [end, y, z], .013, brass, 'satin', 16)
    for (const [x, sign] of [[start, 1], [end, -1]]) {
      parts.rod([x, y, z], [x + sign * .007, y, z], .026, brass, 'satin', 20)
      parts.rod([x + sign * .007, y, z], [x + sign * .022, y, z], .017, brass, 'satin', 16)
    }
  }
}
