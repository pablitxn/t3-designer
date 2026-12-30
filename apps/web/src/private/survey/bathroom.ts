import { doorLeafAllowance, type SurveyKey } from '@t3-designer/scene-schema'
import type { Spans } from './measurements.ts'

/** Face-to-face coordinates for the T3 service rooms. Keep the kitchen face
 * fixed. Only the residual between independent readings becomes a partition.
 * Reject incompatible spans rather than scaling fittings or moving the facade. */
export function bathroomLayout(m: Spans, west: number, east: number, north: number, kitchenFace: number) {
  const check = (valid: boolean, key: SurveyKey) => {
    if (!valid) throw new RangeError(key)
  }
  const wcEdge = west + m.wcWidth, split = west + m.wcReturnWidth
  const wcRear = north + m.wcDepth, wcShort = north + m.wcShortDepth
  const vanityEdge = east - m.bathAisleWidth, vanityBack = vanityEdge - m.vanityDepth
  const vanityEnd = north + m.vanityWidth
  const south = north + m.bathAisleLength, trayStart = south - m.showerWidth
  const trayEdge = east - m.showerClearance, trayBack = trayEdge - m.showerDepth
  const divider = vanityBack - wcEdge, shared = kitchenFace - south
  const glass = trayStart - vanityEnd, opening = m.bathDoorLeaf + doorLeafAllowance
  const wcAxis = (wcEdge + vanityBack) / 2, backThickness = Math.min(.18, trayBack - west)
  // The washer occupies the first module. Leave a small joint before the basin.
  const washer = .60, unit = m.vanityWidth - washer - .01
  check(m.wcShortDepth >= .84 && wcShort < wcRear - .01, 'wcShortDepth')
  check(split > west + .04 && split < wcEdge - .04, 'wcReturnWidth')
  check(m.bathAisleWidth >= .5 && m.bathAisleWidth <= east - wcEdge, 'bathAisleWidth')
  check(m.vanityDepth >= .4 && divider >= .035 && divider <= .5, 'vanityDepth')
  check(unit >= .36, 'vanityWidth')
  check(shared >= .035 && shared <= .5, 'bathAisleLength')
  check(m.showerWidth >= .5 && glass >= .02 && glass <= .3, 'showerWidth')
  check(trayStart - wcRear >= .04, 'wcDepth')
  check(m.showerClearance >= .5 && trayEdge - vanityBack >= .2, 'showerClearance')
  check(m.showerDepth >= .5 && trayBack > west + .04 && trayBack < vanityBack && trayBack - backThickness / 2 < wcAxis, 'showerDepth')
  check(m.showerStep > 0 && m.showerStep < .6, 'showerStep')
  check(m.bathDoorLeaf >= .4 && opening <= m.bathDoorFrame, 'bathDoorLeaf')
  check(m.bathDoorFrame <= m.bathAisleWidth + 1e-6, 'bathDoorFrame')
  return {
    wcEdge, wcRear, wcShort, split, vanityBack, vanityEnd, trayStart, trayEdge, trayBack, south, divider,
    shared, glass, washer, unit, opening, doorOffset: east - (m.bathDoorFrame + opening) / 2,
    wcAxis, kitchenAxis: (kitchenFace + south) / 2, backThickness, wcWall: Math.min(.10, trayStart - wcRear),
  }
}
