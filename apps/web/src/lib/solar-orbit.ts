import type { SolarPosition } from './solar'

// The sky diagram sits above the roof. Fit its radius to the day's peak
// elevation, preserving the azimuth and altitude of every direction vector.
export function solarOrbit(path: readonly SolarPosition[]) {
  const peak = path.reduce((highest, point) => Math.max(highest, point.direction[1]), 0)
  const radius = Math.min(32, 8 / Math.max(peak, .01))
  return ([x, y, z]: SolarPosition['direction']): [number, number, number] =>
    [x * radius, 20 + y * radius, z * radius]
}
