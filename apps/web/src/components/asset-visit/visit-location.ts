import { polygonCentroid } from '@t3-designer/geometry'
import { fixtureDimensions, isFixtureMovable, type Fixture, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { fixtureSurfaceAt, getActiveArchitecture, pointInPolygon } from '../../editor/model.ts'
import { floorFinishOffset } from '../../lib/fixture-sizing.ts'

export type LibraryMatch = { id: string; libraryId: string }
export type Location = { replaceId?: string; position: Fixture['position']; rotation: number; roomId: string }

/** Prefer the current layout, then one which actually contains this revision. */
export function matchingLayout(scene: ProjectSnapshot, attachmentId?: string) {
  const { activeLayoutId, layouts } = getActiveArchitecture(scene)
  if (!attachmentId) return activeLayoutId
  const matches = layouts.filter(layout => layout.fixtures.some(item => item.assetId === attachmentId))
  return matches.find(layout => layout.id === activeLayoutId)?.id ?? matches[0]?.id ?? activeLayoutId
}

export function movableTargets(scene: ProjectSnapshot) {
  const assets = new Map(scene.assets.map(asset => [asset.id, asset]))
  return scene.fixtures.filter(item => {
    const asset = assets.get(item.assetId)
    return asset && isFixtureMovable(item, asset)
      && item.position[1] - fixtureSurfaceAt(scene, [item.position[0], item.position[2]]).floor < .1
  })
}

/** Only a placement is borrowed from a fixture. Its fitted scale never follows it. */
export function visitLocation(scene: ProjectSnapshot, choice: string, depth: number, height: number, keepBack: boolean): Location | null {
  if (!Number.isFinite(depth) || !Number.isFinite(height) || depth <= 0 || height <= 0) return null
  const fixture = movableTargets(scene).find(item => choice === 'fixture:' + item.id)
  const room = scene.apartment.rooms.find(item => choice === 'room:' + item.id)
  if (!fixture && !room) return null
  let [x, z] = fixture ? [fixture.position[0], fixture.position[2]] : polygonCentroid(room!.polygon)
  const rotation = fixture?.rotation ?? 0
  if (fixture && keepBack) {
    const original = scene.assets.find(asset => asset.id === fixture.assetId)!
    const shift = (depth - fixtureDimensions(fixture, original.dimensions)[2]) / 2
    x += Math.sin(rotation) * shift
    z += Math.cos(rotation) * shift
  }
  const point: [number, number] = [x, z]
  const { floor, ceiling } = fixtureSurfaceAt(scene, point)
  const base = Math.max(floor + floorFinishOffset, fixture?.position[1] ?? floor)
  if (!pointInPolygon(point, scene.apartment.perimeter) || (room && !pointInPolygon(point, room.polygon))
    || scene.apartment.floorOpenings?.some(opening => pointInPolygon(point, opening.polygon))
    || base + height > ceiling) return null
  return { replaceId: fixture?.id, rotation, position: [x, base, z], roomId: fixture?.roomId ?? room!.id }
}
