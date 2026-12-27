import { BoxGeometry, Color, Float32BufferAttribute } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
export const linenName = 'Cotton duvet, pillows and folded throw'
type Surface = (u: number, v: number, side: number) => Point

// Shared edge vertices keep the ticking continuous around all four seams.
// Each textile is closed, including its underside when seen from the floor.
function textile(nx: number, nz: number, dye: string | ((v: number) => string), shape: Surface) {
  const box = new BoxGeometry(2, 2, 2, nx, 2, nz)
  const geometry = mergeVertices(box.deleteAttribute('normal').deleteAttribute('uv'))
  const positions = geometry.getAttribute('position'), colors: number[] = []
  const tint = new Color(), color = new Color()
  if (typeof dye === 'string') tint.set(dye)
  for (let i = 0; i < positions.count; i++) {
    const u = positions.getX(i), v = positions.getZ(i), side = positions.getY(i)
    positions.setXYZ(i, ...shape(u, v, side))
    const edge = Math.max(Math.abs(u), Math.abs(v))
    const occlusion = .88 + .12 * side - .05 * edge ** 12
    if (typeof dye === 'function') tint.set(dye(v))
    color.copy(tint).multiplyScalar(occlusion).toArray(colors, colors.length)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

const top = .56 // slats and mattress of the 140 cm frame

function pillow(sign: number, color: string) {
  return textile(28, 18, color, (u, v, side) => {
    const edge = (1 - u ** 2) * (1 - v ** 2)
    const loft = Math.max(0, edge) ** .42
    const wrinkle = Math.sin(24 * u + 2 * v + sign) * v ** 6 + Math.sin(16 * v - u) * u ** 6
    const x = sign * .339 + .332 * u * (1 - .07 * v ** 4) + .008 * v * sign
    const z = -.765 + .202 * v * (1 - .09 * u ** 4) - u * .011
    const y = top + .056 - .031 * v + side * (.008 + loft * (side > 0 ? .086 : .06))
    return [x, y + .007 * wrinkle - .01 * u ** 4, z]
  })
}

// Drapes around the shoulder of the mattress stay inside the frame footprint.
// The folded ends follow the same height field as the duvet underneath.
function cover(x: number, z: number) {
  const flank = Math.max(0, (Math.abs(x) - .61) / .131)
  const drop = .195 * flank ** 2.8 + .024 * Math.max(0, (z - .916) / .087) ** 2
  const billow = .009 * Math.sin(10 * x + 3 * z) * Math.sin(9 * z - 2 * x)
  const pleat = .006 * Math.cos(30 * x - 5 * z) * Math.sin(4 * z + 6 * x)
  return top + .074 + billow + pleat - drop + .009 * Math.sin(24 * z + x) * flank
}

// The tall pillows lean toward the wall. Their local thickness follows the
// normal of the inclined pillowcase, with pinched seams and a flattened base.
function uprightPillow(sign: number, small: boolean, seat: number) {
  const width = small ? .283 : .412, length = small ? .17 : .241
  const depth = small ? .073 : .086, center = small ? -.684 : -.856
  const shade = small ? '#a7b7ac' : '#f7f3ea'
  return textile(30, 20, shade, (u, v, side) => {
    const fullness = ((1 - u ** 2) * (1 - v ** 2)) ** .45
    const pleat = u ** 6 * Math.sin(24 * v + 3 * u) + v ** 6 * Math.sin(32 * u + 2 * v + sign)
    const loft = side * (.006 + depth * fullness + .005 * pleat)
    const x = sign * (small ? .322 : .428) + width * u * (1 - .052 * v ** 4) + .008 * v * sign
    const along = length * v * (1 - .065 * u ** 4) + .009 * Math.sin(5 * u + sign) * v ** 4
    const y = seat + .91 * (length - along) + .414 * loft + .006 * u
    const z = center + .414 * along + .91 * loft + .009 * u * sign
    return [x, Math.max(seat, y), z]
  })
}

// The same swept surface drives the duvet, folded cuff and woven runner.
// Turn down at the mattress edge, leaving both rows of pulls unobstructed.
function brimnesLinen() {
  const top = .40 + .224
  function fold(u: number, z: number, side: number, hem: number, layer = 0): Point {
    const edge = Math.max(0, (Math.abs(u) - .87) / .13)
    const wave = .004 * Math.sin(14 * z + u) + .002 * Math.sin(26 * z - 3 * u)
    const overhang = layer ? .006 : .003 * side
    const x = u * (.954 - .039 * edge ** 2 + (overhang + wave) * edge - .003 * hem)
    const ripple = .011 * Math.cos(11 * x + 3 * z) * Math.sin(8 * z - x)
      + .006 * Math.sin(25 * x - 5 * z) * Math.cos(7 * z + x)
      + .005 * Math.cos(39 * z - 11 * x) * Math.sin(4 * z + 6 * x)
    const upper = top + .093 + ripple + wave * edge - .183 * edge ** 5 - .018 * hem
    const lower = top + .004 * edge - .115 * edge ** 8
    const y = layer ? upper + layer + .009 * side : lower + (upper - lower) * (1 + side) / 2
    return [x, y, z]
  }
  const quilt = textile(60, 48, '#ede9e0', (u, v, side) => {
    const z = .239 + .747 * v + .011 * Math.cos(7 * u + v) - .016 * u ** 8 * v
    return fold(u, z, side, v ** 12)
  })
  const cuff = textile(60, 12, '#fbf7f0', (u, v, side) => {
    const z = -.388 + .125 * v + .012 * Math.cos(5 * u) + .009 * u
    return fold(u, z, side, 0, .018 - .007 * v ** 8)
  })
  const border = (v: number) => Math.abs(Math.abs(v) - .8) < .02 ? '#c1c6b6' : '#63817e'
  const runner = textile(60, 30, border, (u, v, side) => {
    const z = .632 + .226 * v + .016 * Math.cos(5 * u) + .02 * u
    const rumple = .005 * Math.sin(9 * v + 4 * u) + .003 * Math.sin(22 * v - 5 * u + 7 * u ** 2)
    return fold(u, z, side, 0, .018 + rumple - .005 * v ** 12)
  })
  const pillows = [-1, 1].flatMap(sign => [uprightPillow(sign, false, top), uprightPillow(sign, true, top)])
  return mergeGeometries([quilt, cuff, runner, ...pillows])
}

export function beddingGeometry(frame: 'standard' | 'cameron' | 'brimnes' = 'standard') {
  if (frame === 'brimnes') return brimnesLinen()
  const cameron = frame === 'cameron'
  const pillowcase = cameron ? '#d9b3a5' : '#faf6eb'
  const quilt = textile(54, 46, cameron ? '#ceaa9e' : '#eee7db', (u, v, side) => {
    const x = u * (.734 - .023 * v ** 12 + .003 * Math.sin(15 * v + u))
    const z = .208 + .783 * v + .011 * Math.cos(7 * u + v) - .014 * u ** 8 * v
    const hem = Math.max(Math.abs(u), Math.abs(v)) ** 14
    const y = cover(x, z) - .028 + (.031 - .024 * hem) * side
    return [x, y, z]
  })
  const cuff = textile(50, 12, '#fbf7f0', (u, v, side) => {
    const x = u * (.716 - .018 * v ** 8)
    const z = -.474 + .122 * v + .017 * Math.cos(4 * u) + .011 * u
    return [x, cover(x, z) + .012 + .016 * side - .011 * v ** 8, z]
  })
  const runner = textile(54, 22, cameron ? '#e7d8c2' : '#647264', (u, v, side) => {
    const x = u * (.746 - .006 * v ** 8)
    const z = .65 + .211 * v + .013 * Math.cos(6 * u) + .017 * u
    const ripple = .006 * Math.sin(8 * v + u * 4) + .003 * Math.sin(22 * v - 4 * u)
    return [x, cover(x, z) + .019 + .014 * side + ripple - .007 * v ** 12, z]
  })
  const linen = mergeGeometries([quilt, cuff, runner, pillow(1, pillowcase), pillow(-1, pillowcase)])
  return cameron ? linen.scale(1, 1, .95).translate(0, .007, .019) : linen
}
