import { z } from 'zod'
import type { Fixture } from './apartment.ts'

export const AngleSchema = z.number().finite().min(-2 * Math.PI).max(2 * Math.PI)
export const OrientationSchema = z.tuple([AngleSchema, AngleSchema, AngleSchema])
/** Pitch, yaw and roll in radians. Yaw is applied last, as in Three's YXZ order. */
export type Orientation = z.infer<typeof OrientationSchema>
type Vector = [number, number, number]
type Tilt = Pick<Fixture, 'pitch' | 'roll' | 'dimensions'>

export function withinTurn(angle: number) {
  const turn = 2 * Math.PI
  return Math.abs(angle) > turn ? angle % turn : angle
}

// Keep right angles exact so a quarter turn does not change rounded measurements.
function snap(value: number) {
  return Math.abs(value) < 1e-12 ? 0 : value
}

function rotate([x, y, z]: Vector, [pitch, yaw, roll]: Orientation): Vector {
  const c = snap(Math.cos(roll)), s = snap(Math.sin(roll))
  const u = c * x - s * y, v = s * x + c * y
  const cp = snap(Math.cos(pitch)), sp = snap(Math.sin(pitch))
  const w = sp * v + cp * z
  const cy = snap(Math.cos(yaw)), sy = snap(Math.sin(yaw))
  return [cy * u + sy * w, cp * v - sp * z, -sy * u + cy * w]
}

/** Project the authored box onto each axis, without changing its local scale. */
export function orientedDimensions(size: Vector, angles: Orientation): Vector {
  if (!angles.some(Boolean)) return size
  const a = rotate([size[0], 0, 0], angles)
  const b = rotate([0, size[1], 0], angles)
  const c = rotate([0, 0, size[2]], angles)
  const extent = (i: number) => Math.abs(a[i]) + Math.abs(b[i]) + Math.abs(c[i])
  return [extent(0), extent(1), extent(2)]
}

/** The floor plan and collision box already apply the instance's yaw. */
export function fixtureDimensions(fixture: Tilt, natural: Vector): Vector {
  return orientedDimensions(fixture.dimensions ?? natural, [fixture.pitch ?? 0, 0, fixture.roll ?? 0])
}

/** GLBs use a floor-centre origin. Rotate about the box centre and place
 * the lowest corner back on the supporting plane, before the outer yaw. */
export function fixtureModelOffset(fixture: Tilt, natural: Vector): Vector {
  if (!fixture.pitch && !fixture.roll) return [0, 0, 0]
  const size = fixture.dimensions ?? natural
  const [x, y, z] = rotate([0, -size[1] / 2, 0], [fixture.pitch ?? 0, 0, fixture.roll ?? 0])
  return [x, y + fixtureDimensions(fixture, natural)[1] / 2, z]
}

export function fixturePoint(fixture: Tilt & Pick<Fixture, 'position' | 'rotation'>, point: Vector, natural: Vector): Vector {
  const offset = fixtureModelOffset(fixture, natural)
  const [x, y, z] = rotate(point, [fixture.pitch ?? 0, 0, fixture.roll ?? 0])
  const [dx, dy, dz] = rotate([x + offset[0], y + offset[1], z + offset[2]], [0, fixture.rotation, 0])
  return [fixture.position[0] + dx, fixture.position[1] + dy, fixture.position[2] + dz]
}
