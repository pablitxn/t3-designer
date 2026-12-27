import { useMemo } from 'react'
import type { DesignCustomization, Window } from '@t3-designer/scene-schema'
import { Batches } from './Batches'
import { chrome, Parts, white } from './parts'

type Joinery = {
  opening: Window
  height: number
  headroom: number
  thick: number
  design?: DesignCustomization['windows'][string]
  panels: number
  pitch: number
  frame: number
}

function joinery({ opening, height, headroom, thick, design, panels, pitch, frame }: Joinery) {
  const p = new Parts(), half = opening.width / 2
  const balcony = opening.kind === 'balcony-door', full = height >= opening.height
  const finish = design?.frameColor ?? white, bedroom = opening.id.startsWith('bedroom')
  const outer = -thick / 2 - .018, handle = Math.min(balcony ? 1.06 : .72, opening.height * .64)
  if (design?.covering === 'shutter' && design.closure > 0) {
    // The roller passes behind the sash. Narrow, spaced bridges leave
    // real ventilation slots between courses, including in direct sunlight.
    const bottom = opening.height * (1 - design.closure), gap = .0045 * Math.min(1, (1 - design.closure) * 7)
    const span = height - bottom, tint = design.coveringColor
    const rows = Math.ceil(span / .044), step = span / rows
    if (span > .001) {
      for (let i = 0; i < rows; i++) {
        const y = bottom + step * (i + .5)
        p.box([0, y, outer], [opening.width - .018, Math.max(.001, step - gap), .011], tint)
        p.box([0, y - step / 2 + gap + .001, outer + .006], [opening.width - .02, .002, .003], '#7a7e7b')
      }
      if (gap > 0) {
        const n = Math.round(opening.width / .04)
        for (let i = 1; i < n; i++) p.box([(i / n - .5) * opening.width, bottom + span / 2, outer], [.016, span, .006], tint)
      }
      p.box([0, bottom + .013, outer], [opening.width, .026, .019], tint)
    }
  }
  if (full && headroom > .065 && (bedroom || design?.covering === 'shutter')) {
    const z = thick / 2 + .05
    const h = Math.min(.12, headroom - .005)
    p.box([0, height + h / 2, z - .048], [opening.width + .078, h, .175], finish, 'enamel', .009)
    p.box([0, height + .012, z + .042], [opening.width + .064, .005, .006], '#cbc9bd')
    if (bedroom) {
      p.box([0, height + h / 2, z + .044], [.245, .031, .011], '#dcdbd0', 'enamel', .004)
      for (const y of [-.003, .004]) p.box([0, height + h / 2 + y, z + .05], [.219, .0028, .002], '#8f948b')
    }
    if (opening.id === 'bedroom-2-window' && design?.covering !== 'curtain' && headroom > h + .057) {
      const rod = height + h + .03
      p.rod([-half - .28, rod, z + .072], [half + .28, rod, z + .072], .011, '#382d26', 'satin')
      for (const side of [-1, 1]) {
        p.ball([side * (half + .295), rod, z + .072], [.031, .027, .027], '#3f352d', 'satin')
        const x = side * (half + .102)
        p.rod([x, rod, thick / 2], [x, rod, z + .072], .008, '#41332c', 'satin')
        p.rod([x, rod, thick / 2], [x, rod, thick / 2 + .01], .022, '#342d25')
      }
    }
  }
  for (let i = 0; i < panels; i++) {
    const centre = -half + frame + pitch * (i + .5)
    if (balcony) {
      const rail = Math.min(.475, height)
      for (let j = 1; j < 11; j++) p.box([centre + (j / 11 - .5) * (pitch - .075), rail / 2, .046], [.003, rail - .085, .005], '#c6c7bc')
      p.box([centre, rail - .013, .046], [pitch - .042, .042, .029], finish, 'enamel', .003)
    }
    if (design?.style === 'fixed' || design?.style === 'sliding') continue
    const jamb = i === 0 ? -1 : 1, hinge = centre + jamb * (pitch / 2 - .011)
    for (const y of [.158, opening.height / 2, opening.height - .146]) {
      if (y + .035 < height) p.rod([hinge, y - .034, .062], [hinge, y + .034, .062], .009, '#ecece4', 'enamel')
    }
    if (height < handle + .08 || i !== 0 && !(balcony && i === 2)) continue
    const x = centre - jamb * (pitch / 2 - .022)
    p.box([x, handle, .061], [.028, .131, .012], finish, 'enamel', .004)
    p.rod([x, handle + .026, .065], [x, handle + .026, .099], .009, chrome, 'satin')
    p.box([x, handle - .018, .101], [.018, .112, .02], finish, 'enamel', .007)
  }
  return p
}

export function WindowJoinery({ opening, height, headroom, thick, design, panels, pitch, frame }: Joinery) {
  const parts = useMemo(() => joinery({ opening, height, headroom, thick, design, panels, pitch, frame }),
    [opening, height, headroom, thick, design, panels, pitch, frame])
  return <Batches parts={parts} name="Casement hardware and roller" />
}
