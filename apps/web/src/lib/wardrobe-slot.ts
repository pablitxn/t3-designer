import type { Apartment, ProjectSnapshot } from '@t3-designer/scene-schema'
import { fixtureBounds, floorFinishOffset, roomEdges } from './fixture-sizing.ts'

/** Fit the west wall from the window return to the entrance. The shallow
 * arched bay wraps the surveyed projection at the door end. All values are
 * metres. The carcass depth is a design choice, not a survey observation. */
export function wardrobeSlot(apartment: Apartment) {
  if (apartment.id !== 't3-visit') return
  const region = apartment.floorRegions?.find(room => room.id === 'bedroom-1')
  if (!region) return
  const room = roomEdges(apartment, region.id)
  // Keep the radiator feeds at the window and the 120 mm lintel above
  // the entrance clear. Both are part of the existing fitted services.
  const west = room.west + .09 + .006, north = room.north + .09 + .045, south = room.south - .05 - .125
  const depth = .58, width = south - north, east = west + depth
  const bottom = region.floorElevation + floorFinishOffset
  const height = region.ceilingElevation - bottom - .008
  const wall = apartment.walls.find(item => item.id === 'bedroom-1-south')
  const door = apartment.doors.find(item => item.wallId === wall?.id)
  const window = apartment.windows.find(item => item.id === 'bedroom-1-window')
  const frame = apartment.walls.find(item => item.id === window?.wallId)
  if (!wall || !door || wall.from[0] + door.offset < east + .10 ||
    !window || !frame || frame.from[0] + window.offset < east + .055 || height < 2.1) return
  const projection = apartment.walls.find(item => item.id.startsWith('projection-')
    && Math.abs(item.from[0] - item.to[0]) < .001
    && Math.abs(item.from[0] - item.thickness / 2 - (room.west + .09)) < .002
    && Math.abs(item.to[1] - (room.south - .05)) < .002 && !item.baseElevation)
  if (!projection) return
  const nicheWidth = south - projection.from[1] + .008
  const projectionDepth = projection.from[0] + projection.thickness / 2 - west + .008
  if (nicheWidth < .5 || width - nicheWidth < 1.4 || depth - projectionDepth < .15) return
  return { west, east, north, south, bottom, height, depth, width, nicheWidth, projectionDepth }
}

/** Some alternate layouts put a headboard against this wall. Never offer
 * to fit cabinetry through existing furniture or relocate it implicitly. */
export function canFitWardrobe(scene: ProjectSnapshot) {
  const slot = wardrobeSlot(scene.apartment)
  if (!slot) return false
  return !scene.fixtures.some(item => {
    if (item.roomId !== 'bedroom-1') return false
    const size = item.dimensions ?? scene.assets.find(asset => asset.id === item.assetId)?.dimensions
    if (!size) return true
    const bounds = fixtureBounds(item, size)
    return bounds.west < slot.east && bounds.east > slot.west &&
      bounds.north < slot.south && bounds.south > slot.north
  })
}
