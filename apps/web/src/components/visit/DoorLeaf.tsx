import { useMemo } from 'react'
import { Batches } from './Batches'
import { chrome, Parts } from './parts'
import { slate } from './finishes'

type Leaf = { width: number; height: number; visible: number; color: string; entrance: boolean }

function panel({ width: w, height, visible, color, entrance }: Leaf) {
  const p = new Parts(), h = Math.min(visible, height)
  const brass = '#bd9252'
  if (entrance) {
    p.box([w / 2, h / 2, 0], [w, h, .035], color, 'paint', .002)
    const a = .058, b = w - a
    for (const x of [a, b]) p.box([x, (h - .14) / 2 + .068, .02], [.016, h - .14, .007], slate)
    p.box([w / 2, .07, .02], [b - a, .015, .007], slate)
    if (h === height) {
      p.curve([[a, h - .069, .02], [a + .064, h - .058, .02], [w / 2, h - .021, .02],
        [b - .064, h - .058, .02], [b, h - .069, .02]], .008, slate)
      p.rod([w / 2, h * .728, .017], [w / 2, h * .728, .029], .011, brass, 'satin')
      p.rod([w / 2, h * .728, .028], [w / 2, h * .728, .03], .005, '#433b32')
      p.rod([w - .078, 1.21, .018], [w - .078, 1.21, .055], .033, brass, 'satin', 24)
      p.box([w - .078, 1.21, .061], [.013, .045, .013], brass, 'satin', .004)
    }
  } else {
    const rail = .083, opening = w - rail * 2, span = (height - rail * 5) / 4
    for (const x of [rail / 2, w - rail / 2]) p.box([x, h / 2, 0], [rail, h, .035], color)
    for (let i = 0; i <= 4; i++) {
      const base = i * (span + rail), bar = Math.min(rail, h - base)
      if (bar <= 0) break
      p.box([w / 2, base + bar / 2, 0], [opening, bar, .035], color)
      const low = base + rail, high = Math.min(low + span, h)
      if (i === 4 || high <= low) break
      const mid = (low + high) / 2
      p.box([w / 2, mid, 0], [opening, high - low, .015], color)
      for (const sign of [-1, 1]) {
        const z = sign * .013
        for (const x of [rail + .009, w - rail - .009]) p.box([x, mid, z], [.018, high - low, .014], color, 'enamel', .003)
        for (const y of [low + .009, low + span - .009]) {
          if (y < high) p.box([w / 2, y, z], [opening - .03, .018, .014], color, 'enamel', .003)
        }
      }
    }
  }
  if (h > 1.12) for (const sign of [-1, 1]) {
    const x = w - .066
    p.box([x, .98, sign * .021], [.035, .173, .009], chrome, 'satin', .004)
    p.rod([x, 1.017, sign * .023], [x, 1.017, sign * .061], .011, chrome, 'chrome')
    p.box([x - .046, 1.017, sign * .061], [.114, .017, .02], chrome, 'chrome', .008)
    p.rod([x, .95, sign * .025], [x, .95, sign * .029], .007, '#534c40', 'satin')
    for (const y of [.91, 1.052]) p.rod([x, y, sign * .0255], [x, y, sign * .027], .0024, '#958e85', 'satin')
  }
  return p
}

export function DoorLeaf({ width, height, visible, color, entrance }: Leaf) {
  const parts = useMemo(() => panel({ width, height, visible, color, entrance }), [width, height, visible, color, entrance])
  return <Batches parts={parts} name={entrance ? 'Entry lockset and trim' : 'Four-panel door and lever'} />
}
