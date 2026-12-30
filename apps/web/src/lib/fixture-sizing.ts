import { fixtureModelOffset, orientedDimensions, type Apartment, type Asset, type Fixture } from '@t3-designer/scene-schema'
import { pendantDrop } from './pendant-light.ts'

/** The visible room finish sits above the structural slab. */
export const floorFinishOffset = .006

/** Recess the cabinet doors just enough to keep the pulls under the counter.
 * The mesh and the opening mechanism use the same hinge plane. */
export const vanityFaceInset = .039

export function roomEdges(apartment: Apartment, roomId: string) {
  const polygon = apartment.rooms.find(room => room.id === roomId)!.polygon
  const x = polygon.map(point => point[0]), z = polygon.map(point => point[1])
  return { west: Math.min(...x), east: Math.max(...x), north: Math.min(...z), south: Math.max(...z) }
}

export function fixtureScale(fixture: Fixture, asset: Pick<Asset, 'dimensions'>): [number, number, number] {
  // The group is reused across layouts. Reset its scale when returning
  // from a fitted replacement to the model's natural size.
  if (!fixture.dimensions || pendantDrop(asset, fixture)) return [1, 1, 1]
  return fixture.dimensions.map((size, axis) => size / asset.dimensions[axis]) as [number, number, number]
}

/** Keep the anchor at the placement point for dragging. Fitted slots retain
 * their scale on the anchor, unless a tilt requires scaling in model axes. */
export function fixturePose(fixture: Fixture, asset: Asset) {
  const scale = fixtureScale(fixture, asset)
  const identity: [number, number, number] = [1, 1, 1]
  const tilted = !!(fixture.pitch || fixture.roll)
  const rotation: [number, number, number] = [fixture.pitch ?? 0, 0, fixture.roll ?? 0]
  return {
    anchorScale: tilted ? identity : scale,
    model: { rotation, position: fixtureModelOffset(fixture, asset.dimensions), scale: tilted ? scale : identity },
  }
}

/** Axis-aligned bounds of the installed object, in apartment metres. */
export function fixtureBounds(fixture: Fixture, dimensions: Asset['dimensions']) {
  const [width, height, depth] = orientedDimensions(dimensions, [fixture.pitch ?? 0, fixture.rotation, fixture.roll ?? 0])
  const halfX = width / 2, halfZ = depth / 2
  return {
    west: fixture.position[0] - halfX, east: fixture.position[0] + halfX,
    north: fixture.position[2] - halfZ, south: fixture.position[2] + halfZ,
    bottom: fixture.position[1], top: fixture.position[1] + height,
  }
}

export function fittedT3(apartment: Apartment) {
  return apartment.id === 't3-measured' || apartment.id === 't3-demo-reference' || apartment.id === 't3-visit'
}

export function showerLanding(fixtures: Fixture[]) {
  const tray = fixtures.find(f => f.id === 'b-shower'), washer = fixtures.find(f => f.id === 'b-washer')
  if (!tray) return undefined
  if (tray.dimensions) {
    const { west, east, top } = fixtureBounds(tray, tray.dimensions)
    return { west, east, top }
  }
  if (!washer) return undefined
  return { west: tray.position[0] + .40, east: washer.position[0] + .30, top: tray.position[1] + .12 }
}
