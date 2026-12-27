import { useMemo } from 'react'
import { polygonBounds } from '@t3-designer/geometry'
import type { Apartment } from '@t3-designer/scene-schema'
import { Parts, type XYZ } from './parts'
import { Batches } from './Batches'

function rails(apartment: Apartment) {
  const p = new Parts(), teal = '#326667', red = '#754334'
  if (apartment.balcony) {
    const { min, max } = polygonBounds(apartment.balcony.polygon)
    const run = (x1: number, x2: number, z1: number, z2: number) => {
      const alongX = x1 !== x2, length = Math.hypot(x1 - x2, z1 - z2)
      const n = Math.ceil(length / .116)
      for (let i = 0; i <= n; i++) {
        const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n
        const post = !i || i === n || i % 9 === 0, size = post ? .028 : .012
        p.box([x, post ? .53 : .563, z], [size, post ? 1.024 : .909, size], teal, 'satin')
        if (post) p.box([x, .024, z], [.061, .016, .061], teal, 'satin')
      }
      for (const y of [.113, .93, 1.038]) {
        const t = y === 1.038 ? .04 : .018
        const size: XYZ = alongX ? [length + .021, t, t] : [t, t, length + .021]
        p.box([(x1 + x2) / 2, y, (z1 + z2) / 2], size, teal, 'satin', .003)
      }
    }
    const a = min[0] + .026, b = max[0] - .026, c = max[1] - .035
    run(a, b, c, c)
    for (const x of [a, b]) run(x, x, min[1], c)
  }
  for (const w of apartment.windows) {
    if (!w.id.startsWith('bedroom')) continue
    const wall = apartment.walls.find(item => item.id === w.wallId)
    if (!wall) continue
    const x = wall.from[0] + w.offset, z = wall.from[1] - wall.thickness / 2
    p.rod([x - .062, 1.034, z - .092], [x + w.width + .062, 1.034, z - .092], .016, red, 'satin')
    for (const side of [x - .054, x + w.width + .054]) {
      p.rod([side, 1.034, z], [side, 1.034, z - .092], .012, red, 'satin')
      p.box([side, 1.034, z - .008], [.044, .079, .013], red, 'satin')
    }
  }
  return p
}

export function Rails({ apartment }: { apartment: Apartment }) {
  const parts = useMemo(() => rails(apartment), [apartment])
  return <Batches parts={parts} name="Painted steel rails" />
}
