import type { fixtureBounds } from '../../lib/fixture-sizing.ts'
import { casingScale, type boilerBacking } from '../../lib/worktop.ts'
import { counterFinish, stone, timber } from './kitchen.ts'
import { chrome, type Parts, white } from './parts.ts'

type Bounds = ReturnType<typeof fixtureBounds>
type Backing = NonNullable<ReturnType<typeof boilerBacking>>
type Installation = {
  sink: Bounds; drawers: Bounds; oven: Bounds; window: Bounds
  boiler: Bounds | null; upper: Bounds | null; hood: Bounds | null
}

/** Separate the blind window corner from the shallow counter in front of
 * the boiler wall. The sink base between them carries the bowl cutout. */
export function steppedCounter(p: Parts, backing: Backing, fittings: Installation, cutaway: boolean, terrazzo: boolean) {
  const { sink, drawers, oven, window, boiler, upper, hood } = fittings
  const { west, front, north, shoulder, height } = backing
  const top = sink.bottom + (sink.top - sink.bottom) * .90 / 1.05
  const edge = sink.east, face = edge - .028
  for (const [x, a, b] of [[front, north, shoulder], [west, sink.south, window.south]]) {
    p.box([(edge + x) / 2, top - .014, (a + b) / 2], [edge - x, .028, b - a], ...counterFinish(terrazzo))
    p.box([(edge + x - .05) / 2, (top + .077) / 2, (a + b) / 2], [edge - x - .05, top - .135, b - a], '#ab804e', 'oak')
    p.box([(edge + x - .07) / 2, .06, (a + b) / 2], [edge - x - .07, .09, b - a], '#8f6849', 'oak')
  }
  // Narrow framed panel between the sink door and the inside corner.
  const span = shoulder - oven.south, centre = (shoulder + oven.south) / 2
  const rim = Math.min(.05, span / 5), panel = top - .139
  p.box([face - .009, .108 + panel / 2, centre], [.018, panel, span - .004], '#e5c595', 'oak')
  for (const sign of [-1, 1]) {
    p.box([face, .108 + panel / 2, centre + sign * (span - rim - .004) / 2], [.017, panel, rim], timber, 'oak', .002)
    p.box([face, .108 + panel / 2 + sign * (panel - rim) / 2, centre], [.017, rim, span - 2 * rim - .004], timber, 'oak', .002)
  }
  const pull = shoulder - rim / 2
  p.pipe([[face, top - .09, pull], [face + .031, top - .09, pull],
    [face + .031, top - .24, pull], [face, top - .24, pull]], .005, '#ada9a0', 'satin', .008)

  // Return the black upstand around both finished faces. The tall panels
  // stop at the cabinet and hob, leaving the backing visible in between.
  const cap = cutaway ? 1 : height
  function splash(x1: number, x2: number, z1: number, z2: number, end: number) {
    const h = Math.min(end, cap) - top
    p.box([(x1 + x2) / 2, top + h / 2, (z1 + z2) / 2], [x2 - x1, h, z2 - z1], stone, 'stone')
  }
  const low = Math.min(top + .18, boiler?.bottom ?? height)
  splash(west, west + .012, shoulder, window.south, upper?.bottom ?? low)
  splash(west + .012, front, shoulder, shoulder + .006, low)
  splash(front, front + .012, north, shoulder + .006, low)
  splash(front + .012, oven.west, north, north + .012, low)
  splash(oven.west, oven.east, north, north + .012, top + .54)
  splash(oven.east, drawers.east, north, north + .012, low)
  splash(west + .012, window.east, window.south - .012, window.south, top + .066)
  if (cutaway) return

  // The boxing, sleeves and duct are visual estimates.
  if (boiler && boiler.bottom > top + (boiler.top - boiler.bottom) * (casingScale - 1) + .04) {
    const cx = boiler.west + (boiler.east - boiler.west) * .2463
    const y = boiler.bottom - (boiler.top - boiler.bottom) * (casingScale - 1) - .012
    const stop = y < low ? front + .012 : front
    for (const fraction of [.3125, .4625, .6125, .7625]) {
      const z = boiler.north + (boiler.south - boiler.north) * fraction
      p.pipe([[cx, y + .018, z], [cx, y, z], [stop, y, z]], .007, '#b27d54', 'satin', .011)
      p.rod([stop, y, z], [stop + .008, y, z], .016, chrome, 'satin', 16)
    }
  }
  if (boiler && height - boiler.top > .15) {
    const bottom = boiler.top + .025, end = Math.min(shoulder, boiler.south + .18)
    const lip = Math.min(boiler.east + .035, oven.west)
    p.box([(front + lip) / 2, (height + bottom) / 2, (north + end) / 2],
      [lip - front, height - bottom, end - north], white, 'paint', .012)
    const x = (boiler.east + front) / 2, z = (boiler.north + boiler.south) / 2
    p.rod([x, boiler.top, z], [x, bottom, z], .056, chrome, 'satin', 24)
    const y = bottom + Math.min(.16, (height - bottom) / 2)
    const length = Math.min(.14, shoulder - end - .06)
    if (length > .025) {
      const bend = Math.min(.09, length * .82, (x - front) * .76)
      p.rod([front, y, end + length], [x - bend, y, end + length], .054, chrome, 'satin', 32)
      p.curve([[x - bend, y, end + length], [x - .293 * bend, y, end + length - .293 * bend],
        [x, y, end + length - bend]], .054, chrome, 'satin', 20, 32)
      p.rod([x, y, end + length - bend], [x, y, end - .001], .054, chrome, 'satin', 32)
      for (let at = front + .017; at < x - bend - .002; at += .005) {
        p.rod([at, y, end + length], [at + .002, y, end + length], .055, '#c6c6bf', 'satin', 24)
      }
      p.rod([front, y, end + length], [front + .012, y, end + length], .064, '#8e8d86', 'satin', 24)
    }
  }
  if (hood && height > hood.top) {
    const width = (hood.east - hood.west) * .42, depth = (hood.south - hood.north) * .4563
    p.box([(hood.west + hood.east) / 2, (height + hood.top) / 2, hood.north + depth / 2],
      [width, height - hood.top, depth], '#b6b5b2', 'satin', .002)
  }
}
