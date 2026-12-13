import { useEffect, useMemo } from 'react'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'

type Point = [x: number, y: number, z: number]
type Plan = [x: number, z: number]

const granite = ['#b8ab94', '#c4b8a4', '#b6ab9a', '#c8bba2']
const trim = '#d7c9ae', recess = '#49443d', slate = '#454d5b', lead = '#737a80'

// Hard edges keep the ribs legible against the sky even at district scale.
class Surface {
  positions: number[] = []
  colors: number[] = []
  tint = new Color()

  face(color: string, a: Point, b: Point, c: Point, d?: Point) {
    this.tint.set(color)
    this.positions.push(...a, ...b, ...c)
    if (d) this.positions.push(...a, ...c, ...d)
    const { r, g, b: blue } = this.tint
    for (let i = 0; i < (d ? 6 : 3); i++) this.colors.push(r, g, blue)
  }

  finish() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    return geometry
  }
}

// Illustrative exterior. Tower, spire and pinnacle heights follow the diocesan
// guide to Quimper Cathedral, p. 22. The front entrance looks towards -Z.
function cathedral() {
  const stone = new Surface(), glass = new Surface()
  function pier(x: number, z: number, base: number, top: number, width: number, depth: number, color: string) {
    const l = x - width / 2, r = x + width / 2, a = z - depth / 2, b = z + depth / 2
    stone.face(color, [l, base, a], [l, top, a], [r, top, a], [r, base, a])
    stone.face(color, [r, base, b], [r, top, b], [l, top, b], [l, base, b])
    stone.face(color, [l, base, b], [l, top, b], [l, top, a], [l, base, a])
    stone.face(color, [r, base, a], [r, top, a], [r, top, b], [r, base, b])
    stone.face(color, [l, top, a], [l, top, b], [r, top, b], [r, top, a])
  }

  // Local horizontal axis follows a clockwise plan edge. Build the stone
  // reveal and paired lancets on that plane, including around the apse.
  function windowBay(x: number, z: number, dx: number, dz: number, base: number, h: number, w: number, belfry = false) {
    function arch(batch: Surface, color: string, center: number, width: number, y: number, height: number, out: number) {
      const p = (u: number, v: number): Point => [
        x + dx * (center + u * width) + dz * out, y + v, z + dz * (center + u * width) - dx * out,
      ]
      const spring = height - width * .85
      batch.face(color, p(-.5, 0), p(-.5, spring), p(.5, spring), p(.5, 0))
      batch.face(color, p(-.5, spring), p(-.39, spring + width * .43), p(.39, spring + width * .43), p(.5, spring))
      batch.face(color, p(-.39, spring + width * .43), p(0, height), p(.39, spring + width * .43))
    }
    arch(stone, trim, 0, w + .42, base - .18, h + .56, .055)
    arch(stone, recess, 0, w, base, h, .11)
    for (const sign of [-1, 1]) {
      arch(stone, granite[1], sign * w * .23, w * .46, base, h - w * .43, .15)
      arch(belfry ? stone : glass, belfry ? '#292b2d' : '#354757', sign * w * .23, w * .37, base + .12, h - w * .56, .2)
    }
    arch(belfry ? stone : glass, belfry ? '#262829' : '#615450', 0, w * .2, base + h - w * .54, w * .35, .17)
  }

  function spire(x: number, z: number, y: number, width: number, height: number, pierced = false) {
    const radius = width / (2 * Math.cos(Math.PI / 8))
    const corner = (i: number, t: number, scale = 1): Point => {
      const a = i * Math.PI / 4 + Math.PI / 8
      const r = radius * (1 - t) * scale
      return [x + r * Math.cos(a), y + height * t, z + r * Math.sin(a)]
    }
    for (let i = 0; i < 8; i++) {
      const edge = (u: number, t: number, scale = 1): Point => {
        const a = corner(i, t, scale), b = corner(i + 1, t, scale)
        return [a[0] + (b[0] - a[0]) * u, a[1], a[2] + (b[2] - a[2]) * u]
      }
      const tip = corner(i, 1)
      if (!pierced) {
        stone.face(granite[i % 4], edge(0, 0), tip, edge(1, 0))
        continue
      }
      // A recessed inner needle behind the open stone lattice leaves real
      // slivers of sky near the silhouette between the tapering ribs.
      stone.face('#665f55', edge(0, 0, .63), tip, edge(1, 0, .63))
      for (const u of [0, .82]) stone.face(trim, edge(u, 0), tip, edge(u + .18, 0))
      const bands = [0, .22, .41, .57, .7, .8, .86]
      for (let j = 1; j < bands.length; j++) {
        const t = bands[j - 1], rise = bands[j] - t
        stone.face(granite[i % 4], edge(.18, t), edge(.18, t + .022), edge(.82, t + .022), edge(.82, t))
        stone.face(granite[0], edge(.18, t + .52 * rise), edge(.18, t + rise), edge(.5, t + rise))
        stone.face(granite[1], edge(.82, t + .52 * rise), edge(.5, t + rise), edge(.82, t + rise))
      }
      stone.face(trim, edge(.18, .86), tip, edge(.82, .86))
    }
  }

  // Twin towers, recessed belfries and four satellite pinnacles per tower.
  for (const x of [-10.55, 10.55]) {
    pier(x, 6, 0, 40, 10.2, 10.2, granite[0])
    for (const y of [1, 14, 24.6, 38.8, 39.65]) pier(x, 6, y - .25, y + .25, 10.9, 10.9, trim)
    for (const sign of [-1, 1]) {
      for (const offset of [-2.05, 2.05]) {
        for (const [base, height] of [[3, 9.5], [15.2, 8.3], [26, 11.9]]) {
          windowBay(x + offset, 6 - sign * 5.1, sign, 0, base, height, 3.08, true)
          windowBay(x + sign * 5.1, 6 + offset, 0, sign, base, height, 3.08, true)
        }
      }
      for (const side of [-1, 1]) {
        const u = x + sign * 4.88, v = 6 + side * 4.88
        pier(u, v, 0, 25, 2.1, 2.1, granite[1])
        pier(u, v, 25, 43, 1.55, 1.55, trim)
        pier(u, v, 42.6, 43, 1.85, 1.85, granite[1])
        spire(u, v, 43, 1.75, 10)
      }
    }
    spire(x, 6, 40, 8.44, 35.4, true)
  }

  // The crossing has two perpendicular slate ridges. Each roof face
  // runs from its eave to the ridge, then down into the valley.
  pier(0, 39.5, 0, 21.6, 11, 77, granite[2])
  pier(0, 48.5, 0, 21.58, 34, 10, granite[0])
  windowBay(0, 1, 1, 0, .2, 10, 6.7, true)
  windowBay(0, 1, 1, 0, 11.2, 9.4, 6.1)
  stone.face(granite[1], [-5.5, 21.6, 1], [0, 30, 1], [5.5, 21.6, 1])
  pier(0, 39.5, 29.94, 30.25, .28, 77, lead)
  pier(0, 48.5, 29.95, 30.26, 34, .28, lead)
  for (const side of [-1, 1]) {
    const x = side * 5.5, end = side * 17
    const a = side > 0 ? 1 : 78, b = side > 0 ? 78 : 1
    stone.face(slate, [x, 21.6, a], [0, 30, a], [0, 30, b], [x, 21.6, b])
    const z = 48.5 - side * 5
    stone.face(slate, [-end, 21.58, z], [-end, 30, 48.5], [end, 30, 48.5], [end, 21.58, z])
    stone.face(granite[1], [end, 21.58, z], [end, 30, 48.5], [end, 21.58, 48.5 + side * 5])
    windowBay(end, 48.5, 0, side, 4, 16, 6.6)
    for (const dz of [-4.3, 4.3]) {
      pier(end, 48.5 + dz, 0, 22, 1.6, 1.15, trim)
      spire(end, 48.5 + dz, 22, 1.17, 4.8)
    }

    // Lower aisles and repeated flying buttresses framing the clerestory.
    for (const [start, stop, count] of [[10, 43.5, 5], [53.5, 78, 4]]) {
      const step = (stop - start) / count
      const outer = 10.6 * side
      pier(side * 8, (start + stop) / 2, 0, 10.8, 5.2, stop - start, granite[1])
      const front = side > 0 ? start : stop, back = side > 0 ? stop : start
      stone.face('#505865', [outer, 10.8, front], [x, 14.8, front], [x, 14.8, back], [outer, 10.8, back])
      for (let i = 0; i < count; i++) {
        const bay = start + step * (i + .5)
        windowBay(outer, bay, 0, side, 2, 7.7, 3.35)
        windowBay(x, bay, 0, side, 15.1, 5.67, 3.65)
        if (!i && start > 50) continue
        const at = start + step * i
        pier(side * 10.8, at, 0, 15, 1.95, 1.05, granite[i % 4])
        pier(side * 10.8, at, 14.8, 15.24, 2.09, 1.22, trim)
        spire(side * 10.8, at, 15.24, 1.03, 4.3)
        const left = at - side * .42, right = at + side * .42
        const u = side * 10.7
        stone.face(trim, [x, 19.8, left], [x, 19.8, right], [u, 14.9, right], [u, 14.9, left])
        stone.face(recess, [u, 14, left], [u, 14, right], [x, 17.4, right], [x, 17.4, left])
        for (const v of [left, right]) {
          const inner: Point = [x, 17.4, v], outer: Point = [u, 14, v]
          const top: Point = [x, 19.8, v], foot: Point = [u, 14.9, v]
          if (v === left) stone.face(granite[1], inner, top, foot, outer)
          else stone.face(granite[1], outer, foot, top, inner)
        }
      }
    }
  }

  const apse: Plan[] = [[10.6, 78], [8.9, 83.3], [5.1, 88.25], [0, 91.25], [-5.1, 88.25], [-8.9, 83.3], [-10.6, 78]]
  const k = 5.5 / 10.6
  for (let i = 1; i < apse.length; i++) {
    const [x, z] = apse[i - 1], [u, v] = apse[i]
    const len = Math.hypot(u - x, v - z)
    for (const scale of [1, k]) {
      const lower = scale === 1, h = lower ? 10.8 : 21.6
      const a = x * scale, b = 78 + (z - 78) * scale, c = u * scale, d = 78 + (v - 78) * scale
      stone.face(granite[i % 4], [a, 0, b], [a, h, b], [c, h, d], [c, 0, d])
      windowBay((a + c) / 2, (b + d) / 2, (u - x) / len, (v - z) / len, lower ? 2 : 15.1, lower ? 7.7 : 5.67, lower ? 3.2 : 2)
      if (lower) {
        stone.face('#505865', [x, h, z], [x * k, 14.8, 78 + (z - 78) * k], [u * k, 14.8, 78 + (v - 78) * k], [u, h, v])
      } else stone.face(slate, [a, h, b], [0, 30, 78], [c, h, d])
    }
  }
  for (const [x, z] of apse) {
    pier(x, z, 0, 12.5, 1.22, 1.22, trim)
    spire(x, z, 12.5, 1, 4.75)
  }
  return [stone.finish(), glass.finish()] as const
}

export function SaintCorentin({ altitude }: { altitude: number }) {
  const [stone, glass] = useMemo(cathedral, [])
  useEffect(() => () => { stone.dispose(); glass.dispose() }, [stone, glass])
  return <group name="saint-corentin">
    <mesh geometry={stone} raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={.87} />
    </mesh>
    <mesh geometry={glass} raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={.37} emissive="#ffc37a"
        emissiveIntensity={.56 * Math.max(0, Math.min(1, (2 - altitude) / 8))} />
    </mesh>
  </group>
}
