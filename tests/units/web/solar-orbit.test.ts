import assert from 'node:assert/strict'
import test from 'node:test'
import { SOLAR_ORBIT_BASE_M, solarOrbit } from '../../../apps/web/src/lib/solar-orbit.ts'

test('the raised sun path preserves the direction and radius of the ray above the building', () => {
  const project = solarOrbit([{ altitude: 30, azimuth: 180, direction: [0, .5, Math.sqrt(3) / 2], isDaylight: true }])
  assert.deepEqual(project([1, 0, 0]), [16, 23, 0])
  const [x, y, z] = project([0, .5, Math.sqrt(3) / 2])
  assert.equal(y, 31)
  assert.deepEqual([x, y - SOLAR_ORBIT_BASE_M, z], [0, 8, 8 * Math.sqrt(3)])
})
