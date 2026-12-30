import type { fixtureBounds } from '../../lib/fixture-sizing.ts'
import { chrome, Parts, shadow, white, type XYZ } from './parts.ts'

type Bounds = ReturnType<typeof fixtureBounds>

export function vent(p: Parts, [x, y, z]: XYZ, axis: 'x' | 'z') {
  const cream = '#ded6bf'
  const at = (depth: number): XYZ => axis === 'x' ? [x + depth, y, z] : [x, y, z - depth]
  p.box([x, y, z], axis === 'x' ? [.019, .168, .168] : [.168, .168, .019], cream, 'enamel', .004)
  p.rod(at(.01), at(.012), .066, '#342f27', 'paint', 32)
  for (let i = -2; i <= 2; i++) {
    const length = 2 * Math.sqrt(.066 ** 2 - (i * .021) ** 2), pos = at(.015)
    pos[1] += i * .021
    p.box(pos, axis === 'x' ? [.009, .004, length] : [length, .004, .009], cream)
  }
}

function mixer(p: Parts, x: number, y: number, z: number) {
  const face = x + .082
  for (const sign of [-1, 1]) {
    const at = z + sign * .075
    p.rod([x, y, at], [x + .016, y, at], .035, chrome, 'chrome', 24)
    p.rod([x, y, at], [face, y, at], .015, chrome, 'chrome', 16)
    p.rod([face, y, z + sign * .099], [face, y, z + sign * .142], .026, chrome, 'chrome', 28)
    p.ball([face, y, z + sign * .14], [.025, .025, .015], chrome, 'chrome')
    p.rod([face, y, z + sign * .102], [face, y, z + sign * .105], .0264, shadow, 'satin')
    p.rod([face, y + .021, z + sign * .12], [face, y + .031, z + sign * .12], .005, sign > 0 ? '#758aa7' : '#aa5951', 'satin')
  }
  p.rod([face, y, z - .101], [face, y, z + .101], .026, chrome, 'chrome', 32)
  p.rod([face, y, z], [face, y - .056, z], .011, chrome, 'chrome', 16)
  const railX = x + .055, railZ = z - .04
  p.rod([railX, y + .34, railZ], [railX, y + 1.025, railZ], .011, chrome, 'chrome', 16)
  for (const height of [.34, 1.025]) {
    p.rod([x, y + height, railZ], [railX + .02, y + height, railZ], .022, chrome, 'satin', 20)
  }
  const gripY = y + .679, gripX = railX + .056, gripZ = railZ + .036
  p.rod([railX, gripY, railZ], [gripX, gripY, gripZ], .024, chrome, 'satin', 16)
  p.rod([gripX, gripY - .025, gripZ], [gripX, gripY + .04, gripZ], .014, chrome, 'chrome')
  p.curve([[gripX, gripY, gripZ], [gripX + .006, gripY + .093, gripZ + .006],
    [gripX + .045, gripY + .17, gripZ + .027], [gripX + .08, gripY + .19, gripZ + .041]], .014, chrome, 'chrome', 20, 12)
  const hx = gripX + .085, hy = gripY + .187, hz = gripZ + .044
  p.rod([hx - .008, hy + .009, hz], [hx + .009, hy - .008, hz], .042, chrome, 'chrome', 32)
  p.rod([hx + .009, hy - .008, hz], [hx + .011, hy - .01, hz], .039, '#9d9a8b', 'satin', 32)
  for (const r of [.014, .029]) for (let i = 0; i < 12; i++) {
    const off = r * Math.cos(i * Math.PI / 6) * .707
    p.ball([hx + .011 + off, hy - .01 + off, hz + r * Math.sin(i * Math.PI / 6)], [.0015, .0015, .0015], shadow)
  }
  // The hose drops under gravity and returns to the grip on the slide rail.
  const hose: XYZ[] = [[face, y - .049, z], [face + .024, y - .245, z - .024],
    [face + .065, y - .337, z - .139], [face + .066, y - .308, z - .22],
    [face + .062, y - .132, z - .257], [face + .049, y + .147, z - .206],
    [gripX + .006, gripY - .21, gripZ - .037], [gripX, gripY - .022, gripZ]]
  p.curve(hose, .0076, '#b9b5aa', 'satin', 62, 10)
}

export function shower(p: Parts, tray: Bounds, east: number, height: number, cutaway: boolean, end: number) {
  const x = tray.east, z = Math.min(tray.south - .006, end - .016), frame = tray.north + .014
  const sill = tray.top, h = cutaway ? 1 - sill : Math.min(height - sill - .21, 1.93)
  const length = Math.min(east - x - .04, tray.south - tray.north - .015)
  const mid = sill + h / 2
  // The frosted leaf is parked along the side wall, clear of the entry.
  p.box([x + length / 2, mid, z], [length, h, .009], '#bad1c5', 'frost', .004)
  p.rod([x, sill, z], [x, sill + h, z], .012, white, 'enamel')
  p.box([x + length, mid, z], [.005, h, .012], '#514b3d', 'satin')
  p.box([x, mid, frame], [.04, h, .032], white, 'enamel', .004)
  p.box([x + .004, mid, frame + .018], [.018, h, .005], '#433f37')
  p.box([x - .012, sill + .003, (frame + z) / 2], [.032, .008, z - frame], '#e0dfd5', 'enamel')
  if (cutaway) return
  const knobX = x + length - .061
  p.rod([knobX, mid, z], [knobX, mid, z - .032], .012, white, 'enamel')
  p.rod([knobX, mid, z - .03], [knobX, mid, z - .045], .023, white, 'enamel', 20)
  mixer(p, tray.west, sill + .917, (tray.north + tray.south) / 2)
  vent(p, [tray.west, height - .324, tray.north + .159], 'x')
  const lightX = (tray.west + tray.east) / 2, lightZ = (tray.north + tray.south) / 2
  p.rod([lightX, height, lightZ], [lightX, height - .008, lightZ], .051, white, 'enamel', 28)
  p.rod([lightX, height - .007, lightZ], [lightX, height - .01, lightZ], .032, '#544f40', 'satin', 28)
  for (let i = 0; i < 2; i++) {
    const side = z - .009 - i * .026, y = 1.855 + i * .047, high = 2.25 + i * .05
    const a = x - .361 + i * .044, b = x + .188 + i * .044
    p.pipe([[tray.west, y, side], [a, y, side], [a, high, side], [b, high, side],
      [b, y, side], [east - .036, y, side], [east - .036, y, frame - 1.29]], .011, white, 'enamel', .024)
    const riser = a + .127 + i * .063
    p.pipe([[riser, high, side], [riser, high, side - .05], [riser, height - .15, side - .05]], .008, white, 'enamel')
    p.rod([riser, height - .165, side - .05], [riser, height - .09, side - .05], .022, '#795d3d', 'satin')
  }
}
