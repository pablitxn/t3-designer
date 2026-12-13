import { useContext, useMemo } from 'react'
import { Matrix4, Vector3 } from 'three'
import { useInstances, type Part } from './useSiteInstances'
import { siteRandom } from '../lib/site-trees'
import { SiteShadowCoverage } from './site-shadows'
import { QuayLanterns } from './QuayLanterns'

type Bridge = { a: [number, number]; b: [number, number]; width: number; pedestrian?: boolean }

const steel = '#264966', paint = '#5487a2', trim = '#90b9cc'
const timber = ['#b9906c', '#af8968', '#ba9672', '#a88667', '#b79576']
const blooms = ['#c74345', '#ef7351', '#ffbc45', '#e65f76']

// Local X runs from quay to quay. Posts stay plumb as the girders, timber
// courses and handrails follow the camber. Only the approaches touch land.
function bridgeParts(bridges: readonly Bridge[]) {
  const structure: Part[] = [], planting: Part[] = [], lanterns: Part[] = []
  const scale = new Vector3()
  const random = siteRandom(3271)
  for (const { a, b, width, pedestrian } of bridges) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz)
    if (length < 1) continue
    const frame = new Matrix4().makeRotationY(-Math.atan2(dz, dx)).setPosition(a[0], 0, a[1])
    const bays = Math.round(length / 1.65), step = length / bays
    const deck = (x: number) => .12 + .08 * x * (1 - x / length)
    function part(batch: Part[], color: string, x: number, y: number, z: number,
      w: number, h: number, d: number, angle = 0) {
      const matrix = new Matrix4().makeRotationZ(angle).scale(scale.set(w, h, d))
      batch.push({ matrix: matrix.setPosition(x, y, z).premultiply(frame), color })
    }
    function beam(color: string, x0: number, y0: number, x1: number, y1: number,
      z: number, height: number, depth: number) {
      part(structure, color, (x0 + x1) / 2, (y0 + y1) / 2, z,
        Math.hypot(x1 - x0, y1 - y0), height, depth, Math.atan2(y1 - y0, x1 - x0))
    }
    if (pedestrian === false) {
      part(structure, '#a39988', length / 2, -.38, 0, length + 1.2, .78, width)
      part(structure, '#717375', length / 2, .02, 0, length + 1.2, .04, width - 1.2)
      for (const side of [-1, 1]) {
        const edge = side * (width / 2 - .18)
        part(structure, '#ccc4ae', length / 2, .09, edge, length, .16, .6)
        for (const h of [.58, 1.14]) part(structure, steel, length / 2, h, edge, length, .07, .08)
        for (let i = 0; i <= bays; i++) part(structure, steel, i * step, .65, edge, .07, 1, .07)
      }
      continue
    }
    // Surveyed footpaths have a straight deck. Only the illustrative
    // crossings (no classification) use the arched timber and flower boxes.
    if (pedestrian === true) {
      const middle = length / 2
      part(structure, '#aeb0ac', middle, -.045, 0, length, .17, width)
      for (const end of [-1, 1]) {
        const x = end < 0 ? 0 : length
        part(structure, '#827e73', x, -.85, 0, .56, 1.43, width + .12)
        beam('#bab9b0', x, -.04, x + end * 1.1, -.12, 0, .16, width)
      }
      for (let i = 0; i <= bays; i++) {
        part(structure, '#555e60', i * step, -.25, 0, .12, .23, width - .42)
        if (i > 0 && i < bays && i % 2 === 0)
          part(structure, '#828985', i * step, .042, 0, .024, .006, width - .18)
      }
      for (const side of [-1, 1]) {
        const edge = side * (width / 2 - .075)
        part(structure, '#566165', middle, -.31, edge - side * .14, length, .37, .16)
        part(structure, '#738084', middle, .1, edge, length, .12, .12)
        for (const y of [.42, .69, .96])
          part(structure, '#879193', middle, y, edge, length, .026, .028)
        part(structure, '#626d70', middle, 1.15, edge, length + .06, .06, .075)
        for (let i = 0; i <= bays; i++)
          part(structure, '#677376', i * step, .64, edge, .06, .98, .055)
      }
      continue
    }
    for (const end of [-1, 1]) {
      const x = end < 0 ? 0 : length
      part(structure, '#a39988', x + end * .22, -.085, 0, .56, .41, width + .12)
      beam('#bdb29e', x + end * .5, .04, x + end * 1.5, -.12, 0, .16, width + .12)
    }
    const count = Math.ceil(length / .16), pitch = length / count
    for (let i = 0; i < count; i++) {
      const x = pitch * i, next = x + pitch - .006
      beam(timber[Math.floor(random() * timber.length)], x, deck(x) - .035,
        next, deck(next) - .035, 0, .07, width)
    }
    for (let i = 0; i <= bays; i++) {
      const x = i * step, y = deck(x), next = x + step, rise = deck(next)
      part(structure, steel, x, y - .18, 0, .12, .23, width - .06)
      if (i < bays) beam(steel, x, y - .11, next, rise - .11, 0, .09, width - .14)
      for (const side of [-1, 1]) {
        const z = side * (width / 2 - .075)
        const lamp = i === 0 || i === bays || i === Math.floor(bays / 2)
        const post = lamp ? 2.12 : 1.16
        part(structure, steel, x, y + post / 2, z, .095, post, .095)
        part(structure, paint, x, y + .09, z, .145, .2, .145)
        part(structure, trim, x, y + 1.15, z, .135, .055, .135)
        if (lamp) {
          part(structure, steel, x, y + 2.12, z, .25, .075, .25)
          part(lanterns, '#fff1cf', x, y + 2.29, z, .19, .29, .19)
          part(structure, steel, x, y + 2.46, z, .31, .06, .31)
          part(structure, paint, x, y + 2.515, z, .19, .055, .19)
        }
        if (i === bays) continue
        const rail = (color: string, offset: number, h: number, d: number) =>
          beam(color, x, y + offset, next, rise + offset, z, h, d)
        rail(steel, -.25, .39, .12)
        rail(paint, -.43, .06, .18)
        rail(paint, .21, .07, .065)
        rail(trim, 1.09, .065, .085)
        beam(paint, x, y + .21, next, rise + 1.09, z - .016, .043, .032)
        beam(paint, x, y + 1.09, next, rise + .21, z + .016, .043, .032)
        if (i % 2 !== 0) continue
        // Brackets carry the boxes outside the pedestrian clearance.
        const mid = x + step / 2, top = deck(mid), outer = z + side * .2
        for (const offset of [-.4, .4]) {
          part(structure, steel, mid + offset, top + .855, z + side * .16, .055, .055, .34)
          part(structure, steel, mid + offset, top + .97, z, .055, .24, .055)
        }
        part(structure, steel, mid, top + .975, outer, 1.12, .19, .25)
        part(structure, paint, mid, top + 1.065, outer, 1.17, .045, .28)
        for (let clump = 0; clump < 7; clump++) {
          const cx = mid + (clump - 3) * .16, cy = top + 1.1 + random() * .08
          const tint = random() < .5 ? '#658238' : '#446431'
          part(planting, tint, cx, cy, outer, .32, .23, .42, random())
          part(planting, tint, cx, cy - .11, outer + side * .16, .18, .27 + random() * .19, .19)
          for (let j = 0; j < 3; j++) {
            const flower = blooms[Math.floor(random() * blooms.length)]
            part(planting, flower, cx + random() * .14 - .07, cy + .11 - j * .07,
              outer + side * j * .11, .13, .12, .145, random())
          }
        }
      }
    }
  }
  return { structure, planting, lanterns }
}

export function OdetBridges({ bridges, altitude }: { bridges: readonly Bridge[]; altitude: number }) {
  const receiveShadow = useContext(SiteShadowCoverage)
  const { structure, planting, lanterns } = useMemo(() => bridgeParts(bridges), [bridges])
  const frame = useInstances(structure), flowers = useInstances(planting)
  return <group name="illustrative-odet-footbridges">
    <instancedMesh ref={frame} args={[undefined, undefined, structure.length]} receiveShadow={receiveShadow} raycast={() => null}>
      <boxGeometry />
      <meshStandardMaterial roughness={.73} />
    </instancedMesh>
    {planting.length > 0 && <instancedMesh ref={flowers} args={[undefined, undefined, planting.length]} receiveShadow={receiveShadow} raycast={() => null}>
      <icosahedronGeometry args={[.5, 0]} />
      <meshLambertMaterial />
    </instancedMesh>}
    {lanterns.length > 0 && <QuayLanterns parts={lanterns} altitude={altitude} />}
  </group>
}
