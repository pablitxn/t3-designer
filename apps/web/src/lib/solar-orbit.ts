import type { SolarPosition } from '@t3-designer/scene-model/solar'

// Shared by the diagram and its dashed ray. Lighting uses the original sun direction.
export const SOLAR_ORBIT_BASE_M = 23

// The sky diagram sits above the roof. Fit its radius to the day's peak
// elevation, preserving the azimuth and altitude of every direction vector.
export function solarOrbit(path: readonly SolarPosition[]) {
  const peak = path.reduce((highest, point) => Math.max(highest, point.direction[1]), 0)
  const radius = Math.min(32, 8 / Math.max(peak, .01))
  return ([x, y, z]: SolarPosition['direction']): [number, number, number] =>
    [x * radius, SOLAR_ORBIT_BASE_M + y * radius, z * radius]
}
