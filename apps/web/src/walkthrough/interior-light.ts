import { apartmentBounds, wallLength } from '@t3-designer/geometry'
import { pointInEditorPolygon, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { isRiceLamp } from '../lib/rice-paper-lamp.ts'
import { buildWalkWorld, type WalkBlocker, type WalkDoorStates } from './navigation.ts'

// The field is local to one level, so vertically overlapping rooms cannot
// illuminate or occlude each other. Only projected indirect light uses it.
// Direct sun and point lights still trace the actual geometry via shadow maps.
export type FixtureContacts = (base: WalkBlocker) => WalkBlocker
export function bakeInteriorLight(snapshot: ProjectSnapshot, doors: WalkDoorStates, contacts?: FixtureContacts) {
  const { apartment, customization, geometry } = snapshot
  const bounds = apartmentBounds(apartment)
  const scale = Math.min(26, 320 / (Math.max(bounds.width, bounds.depth) + 1))
  const width = Math.ceil((bounds.width + 1) * scale), depth = Math.ceil((bounds.depth + 1) * scale)
  const left = bounds.min[0] - .5, top = bounds.min[1] - .5
  // R: floor contact, G: ceiling contact, B: diffuse sky, A: wall corners.
  const pixels = new Uint8Array(width * depth * 4)
  const sky = new Float32Array(width * depth)
  const gridX = (x: number) => Math.floor((x - left) * scale)
  const gridZ = (z: number) => Math.floor((z - top) * scale)

  // The translucent shade crosses the 1.2 m sky cut. Keep its floor contact
  // and walking obstacle without projecting a solid column up the wall.
  const shades = new Set(snapshot.assets.filter(isRiceLamp).map(asset => asset.id))
  const diffusers = new Set(snapshot.fixtures.filter(item => shades.has(item.assetId)).map(item => item.id))
  for (const base of buildWalkWorld(snapshot, doors).blockers) {
    const box = contacts ? contacts(base) : base
    const { center: [x, z], cos, sin, halfWidth, halfDepth, bottom } = box
    const region = apartment.floorRegions?.find(region => pointInEditorPolygon(box.center, region.polygon))
    const floor = region?.floorElevation ?? geometry.floor.elevation
    const ceiling = region?.ceilingElevation ?? geometry.ceiling.elevation
    const floorWeight = Math.exp(-Math.max(0, bottom - floor) * 5)
    const ceilingWeight = Math.exp(-Math.max(0, ceiling - box.top) * 5)
    const blocksSky = bottom < floor + 1.4 && box.top > floor + 1.2 && !(box.fixtureId && diffusers.has(box.fixtureId))
    const rx = Math.abs(cos) * halfWidth + Math.abs(sin) * halfDepth + .5
    const rz = Math.abs(sin) * halfWidth + Math.abs(cos) * halfDepth + .5
    const endZ = Math.min(depth - 1, gridZ(z + rz)), endX = Math.min(width - 1, gridX(x + rx))
    for (let j = Math.max(0, gridZ(z - rz)); j <= endZ; j++) {
      const dz = top + (j + .5) / scale - z
      for (let i = Math.max(0, gridX(x - rx)); i <= endX; i++) {
        const dx = left + (i + .5) / scale - x
        const u = Math.max(0, Math.abs(dx * cos - dz * sin) - halfWidth)
        const v = Math.max(0, Math.abs(dx * sin + dz * cos) - halfDepth)
        const distance = Math.sqrt(u * u + v * v)
        if (distance > .5) continue
        const index = j * width + i
        if (blocksSky && distance < .45 / scale) sky[index] = -1
        const shade = 255 * (1 - distance * 2) ** 3
        const p = index * 4
        pixels[p] = Math.max(pixels[p], shade * floorWeight)
        pixels[p + 1] = Math.max(pixels[p + 1], shade * ceilingWeight)
        if (blocksSky) pixels[p + 3] = Math.max(pixels[p + 3], shade)
      }
    }
  }

  // Seed the open area of each window, including reversed wall winding.
  // Propagate diffuse daylight around corners and through open doorways.
  for (const opening of apartment.windows) {
    const wall = apartment.walls.find(candidate => candidate.id === opening.wallId)
    if (!wall || wall.kind !== 'exterior') continue
    const detail = customization?.windows[opening.id]
    const fraction = detail && detail.covering !== 'none' ? 1 - detail.closure : 1
    if (!fraction) continue
    const length = wallLength(wall)
    const ux = (wall.to[0] - wall.from[0]) / length, uz = (wall.to[1] - wall.from[1]) / length
    const energy = Math.min(1, Math.sqrt(opening.width * opening.height / 2)) * fraction
    const steps = Math.ceil(opening.width * scale)
    for (const side of [-1, 1]) for (let i = 0; i <= steps; i++) {
      const along = opening.offset + opening.width * i / steps
      const across = (wall.thickness / 2 + 1.5 / scale) * side
      const x = gridX(wall.from[0] + ux * along - uz * across)
      const z = gridZ(wall.from[1] + uz * along + ux * across)
      if (x < 0 || z < 0 || x >= width || z >= depth) continue
      const index = z * width + x
      if (sky[index] >= 0) sky[index] = Math.max(sky[index], energy)
    }
  }

  // A bounded eight-neighbour distance transform. The falloff is in metres,
  // independent of floor area, render resolution or camera position.
  const straight = Math.exp(-.55 / scale), diagonal = straight ** Math.SQRT2
  for (const step of [1, -1, 1, -1]) {
    const stride = step * width
    for (let z = step > 0 ? 1 : depth - 2; z > 0 && z < depth - 1; z += step) {
      for (let x = step > 0 ? 1 : width - 2; x > 0 && x < width - 1; x += step) {
        const p = z * width + x
        if (sky[p] < 0) continue
        sky[p] = Math.max(sky[p], Math.max(sky[p - step], sky[p - stride]) * straight,
          Math.max(sky[p - stride - 1], sky[p - stride + 1]) * diagonal)
      }
    }
  }
  // Diffuse the projected penumbra over tall fixtures. Only the skylight
  // channel is softened, leaving precise contact footprints intact.
  for (let i = 0; i < sky.length; i++) sky[i] = Math.max(0, sky[i])
  const mix = Math.exp(-8 / scale)
  for (const step of [1, -1, width, -width]) {
    const stride = Math.abs(step)
    for (let i = stride; i < sky.length; i++) {
      const p = step > 0 ? i : sky.length - 1 - i
      if (stride === 1 && (p % width === 0 || p % width === width - 1)) continue
      sky[p] += (sky[p - step] - sky[p]) * mix
    }
  }
  for (let i = 0; i < sky.length; i++) pixels[i * 4 + 2] = 255 * sky[i]
  return { pixels, width, depth, left, top, scale }
}
