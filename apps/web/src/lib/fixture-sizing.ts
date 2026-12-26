import type { Apartment, Asset, Fixture } from '@t3-designer/scene-schema'

export function fixtureScale(fixture: Fixture, asset: Pick<Asset, 'dimensions'>): [number, number, number] {
  // The group is reused across layouts. Reset its scale when returning
  // from a fitted replacement to the model's natural size.
  if (!fixture.dimensions) return [1, 1, 1]
  return fixture.dimensions.map((size, axis) => size / asset.dimensions[axis]) as [number, number, number]
}

/** Axis-aligned bounds of the installed object, in apartment metres. */
export function fixtureBounds(fixture: Fixture, dimensions: Asset['dimensions']) {
  const cosine = Math.abs(Math.cos(fixture.rotation))
  const sine = Math.abs(Math.sin(fixture.rotation))
  const halfX = (dimensions[0] * cosine + dimensions[2] * sine) / 2
  const halfZ = (dimensions[0] * sine + dimensions[2] * cosine) / 2
  return {
    west: fixture.position[0] - halfX, east: fixture.position[0] + halfX,
    north: fixture.position[2] - halfZ, south: fixture.position[2] + halfZ,
    bottom: fixture.position[1], top: fixture.position[1] + dimensions[1],
  }
}

export function fittedT3(apartment: Apartment) {
  return apartment.id === 't3-measured' || apartment.id === 't3-demo-reference'
}

export function showerLanding(fixtures: Fixture[]) {
  const tray = fixtures.find(f => f.id === 'b-shower'), washer = fixtures.find(f => f.id === 'b-washer')
  if (!tray || !washer) return undefined
  return { west: tray.position[0] + .40, east: washer.position[0] + .30, top: tray.position[1] + .12 }
}
