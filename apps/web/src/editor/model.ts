import { polygonCentroid, segmentWall, wallLength, wallRotation } from '@t3-designer/geometry'
import { splitTargetBuildingFootprint } from '../data/apartment-placement.ts'
import { pendantDrop, validDrop } from '../lib/pendant-light.ts'
import { floorFinishOffset } from '../lib/fixture-sizing.ts'
import { isMonsteraRug } from '../lib/monstera-rug.ts'
import { DesignCustomizationSchema, LightSourceSchema, ProjectSnapshotSchema, WallSchema, defaultDesignCustomization, fixtureDimensions, getAssetMobility, isFixtureMovable, pointInEditorPolygon, type ArchitectureVariant, type DesignCustomization, type FixedLight, type Fixture, type FurnitureLayout, type LightSource, type Orientation, type Point2D, type ProjectEditor, type ProjectSnapshot, type Wall } from '@t3-designer/scene-schema'

export type EditorSnapshot = ProjectSnapshot & { editor: ProjectEditor }
export type TrialSelection = { layoutId: string; fixtureId: string }

/** Resolve a private inspection against the loaded scene only. An asset may
 * appear more than once, so never guess which instance the link refers to. */
export function fixtureInspection(snapshot: ProjectSnapshot, hash: string, alternateAssetId?: (fixture: Fixture) => string | undefined) {
  const prefix = '#inspect?'
  if (!hash.startsWith(prefix)) return null
  const params = new URLSearchParams(hash.slice(prefix.length))
  const architecture = getActiveArchitecture(snapshot)
  const layout = architecture.layouts.find(item => item.id === params.get('layout'))
  if (!layout) return null
  const assetId = params.get('asset')
  if (!assetId) return null
  let matches = layout.fixtures.filter(item => item.assetId === assetId)
  if (!matches.length && alternateAssetId) matches = layout.fixtures.filter(item => alternateAssetId(item) === assetId)
  // Matching bedside tables share a model. A fixture can disambiguate them
  // only within the requested layout and only if it uses that asset.
  const fixtures = params.getAll('fixture')
  if (fixtures.length > 1) return null
  if (fixtures.length === 1) matches = matches.filter(item => item.id === fixtures[0])
  if (matches.length !== 1) return null
  return { architectureId: architecture.id, layoutId: layout.id, fixtureId: matches[0].id }
}

export type FixtureEdit = Partial<Pick<Fixture, 'position' | 'rotation' | 'roomId' | 'label'>>
export type PartitionInput = Pick<Wall, 'id' | 'from' | 'to' | 'height' | 'thickness'>
const epsilon = 1e-8
const fullTurn = Math.PI * 2

function requireId(id: string) {
  if (!id.trim() || id.length > 128) throw new Error('Invalid ID')
  return id
}
function requireName(name: string) {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > 80) throw new Error('Name must contain 1–80 characters')
  return trimmed
}
function validated(snapshot: EditorSnapshot): EditorSnapshot {
  // Validate without replacing unchanged object references, which lets the
  // renderer retain loaded models and geometry between furniture operations.
  ProjectSnapshotSchema.parse(snapshot)
  return snapshot
}

export function ensureEditor(snapshot: ProjectSnapshot): EditorSnapshot {
  if (snapshot.editor) return snapshot as EditorSnapshot
  return validated({ ...snapshot, editor: {
    schemaVersion: 1, activeArchitectureId: 'architecture-original',
    architectures: [{ id: 'architecture-original', name: 'Original', apartment: snapshot.apartment, partitionWallIds: [], activeLayoutId: 'layout-original', layouts: [{ id: 'layout-original', name: 'Original', fixtures: snapshot.fixtures, ...(snapshot.customization ? { customization: snapshot.customization } : {}) }] }],
  } })
}
export function getActiveArchitecture(snapshot: ProjectSnapshot): ArchitectureVariant {
  const editor = ensureEditor(snapshot).editor
  const architecture = editor.architectures.find(item => item.id === editor.activeArchitectureId)
  if (!architecture) throw new Error('Unknown architecture')
  return architecture
}
export function getActiveLayout(snapshot: ProjectSnapshot): FurnitureLayout {
  const architecture = getActiveArchitecture(snapshot)
  const layout = architecture.layouts.find(item => item.id === architecture.activeLayoutId)
  if (!layout) throw new Error('Unknown layout')
  return layout
}

/** Rebuild renderer-neutral solids, retaining context and evidence metadata. */
export function rebuildApartmentGeometry(snapshot: ProjectSnapshot): ProjectSnapshot['geometry'] {
  const { apartment, geometry } = snapshot
  return { ...geometry,
    floor: { ...geometry.floor, polygon: apartment.perimeter },
    ceiling: { ...geometry.ceiling, polygon: apartment.perimeter },
    walls: apartment.walls.map(wall => {
      const length = wallLength(wall)
      const ux = (wall.to[0] - wall.from[0]) / length, uz = (wall.to[1] - wall.from[1]) / length
      return { wallId: wall.id, solids: segmentWall(wall, [...apartment.doors, ...apartment.windows]).map(segment => ({
        position: [wall.from[0] + ux * (segment.offset + segment.length / 2), (wall.baseElevation ?? 0) + segment.bottom + segment.height / 2, wall.from[1] + uz * (segment.offset + segment.length / 2)] as [number, number, number],
        scale: [segment.length, segment.height, wall.thickness] as [number, number, number],
        rotationY: wallRotation(wall) || 0,
      })) }
    }),
  }
}

function materialize(snapshot: EditorSnapshot): EditorSnapshot {
  const architecture = getActiveArchitecture(snapshot), layout = getActiveLayout(snapshot)
  const next = { ...snapshot, apartment: architecture.apartment, fixtures: layout.fixtures }
  if (layout.customization) next.customization = layout.customization
  else delete next.customization
  if (snapshot.apartment !== architecture.apartment) {
    next.geometry = rebuildApartmentGeometry(next)
    if (architecture.survey || architecture.apartment.id === 't3-demo-reference') {
      const xs = next.apartment.perimeter.map(p => p[0]), zs = next.apartment.perimeter.map(p => p[1])
      const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs)
      const bounds = { minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ }
      const wallHeight = Math.max(...next.apartment.walls.map(wall => wall.height))
      next.placement = { ...next.placement, bounds, wallHeight }
      next.geometry.ceiling.elevation = wallHeight
      next.geometry.contextSections = { ...next.geometry.contextSections, ceilingBase: next.placement.floorElevation + wallHeight, ...splitTargetBuildingFootprint(.2, bounds) }
    }
  }
  return validated(next)
}
function replaceArchitecture(snapshot: EditorSnapshot, architecture: ArchitectureVariant): EditorSnapshot {
  return materialize({ ...snapshot, editor: { ...snapshot.editor, architectures: snapshot.editor.architectures.map(item => item.id === architecture.id ? architecture : item) } })
}
function replaceFixtures(snapshot: ProjectSnapshot, fixtures: Fixture[]): EditorSnapshot {
  const editorSnapshot = ensureEditor(snapshot), architecture = getActiveArchitecture(editorSnapshot)
  return replaceArchitecture(editorSnapshot, { ...architecture, layouts: architecture.layouts.map(layout => layout.id === architecture.activeLayoutId ? { ...layout, fixtures } : layout) })
}

/** Adapter for an existing scene control which edits the materialized root. */
export function syncActiveScene(snapshot: ProjectSnapshot): EditorSnapshot {
  const editorSnapshot = ensureEditor(snapshot), architecture = getActiveArchitecture(editorSnapshot)
  const previousFixtures = getActiveLayout(editorSnapshot).fixtures
  for (const original of previousFixtures) {
    if (isFixtureMovable(original, snapshot.assets.find(asset => asset.id === original.assetId))) continue
    const candidate = snapshot.fixtures.find(fixture => fixture.id === original.id)
    if (!candidate || candidate.assetId !== original.assetId || candidate.roomId !== original.roomId
      || candidate.rotation !== original.rotation || candidate.pitch !== original.pitch || candidate.roll !== original.roll
      || candidate.position.some((value, axis) => value !== original.position[axis])
      || isFixtureMovable(candidate, snapshot.assets.find(asset => asset.id === candidate.assetId))) throw new Error('Fixed objects cannot be rearranged')
  }
  for (const candidate of snapshot.fixtures) {
    if (!previousFixtures.some(fixture => fixture.id === candidate.id)
      && !isFixtureMovable(candidate, snapshot.assets.find(asset => asset.id === candidate.assetId))) throw new Error('Fixed objects cannot be added as furniture')
  }
  const next = snapshot.apartment === architecture.apartment ? editorSnapshot : { ...editorSnapshot, geometry: rebuildApartmentGeometry(snapshot) }
  return replaceArchitecture(next, { ...architecture, apartment: snapshot.apartment, layouts: architecture.layouts.map(layout => {
    if (layout.id !== architecture.activeLayoutId) return layout
    const updated = { ...layout, fixtures: snapshot.fixtures }
    if (snapshot.customization) updated.customization = snapshot.customization
    else delete updated.customization
    return updated
  }) })
}

/** Appearance and lighting belong to the active furniture/design alternative. */
export function updateCustomization(snapshot: ProjectSnapshot, customization: DesignCustomization): EditorSnapshot {
  const next = ensureEditor(snapshot), architecture = getActiveArchitecture(next)
  const parsed = DesignCustomizationSchema.parse(customization)
  return replaceArchitecture(next, { ...architecture, layouts: architecture.layouts.map(layout => layout.id === architecture.activeLayoutId ? { ...layout, customization: parsed } : layout) })
}

export function setFixtureLight(snapshot: ProjectSnapshot, id: string, light: LightSource | undefined): EditorSnapshot {
  const next = ensureEditor(snapshot), fixture = next.fixtures.find(item => item.id === id)
  if (!fixture) throw new Error('Unknown object')
  const updated = { ...fixture }
  if (light) updated.light = LightSourceSchema.parse(light)
  else delete updated.light
  return replaceFixtures(next, next.fixtures.map(item => item.id === id ? updated : item))
}

export function addFixedLight(snapshot: ProjectSnapshot, roomId: string, id: string): EditorSnapshot {
  const next = ensureEditor(snapshot), room = next.apartment.rooms.find(item => item.id === roomId)
  requireId(id)
  if (!room) throw new Error('Unknown room')
  const customization = next.customization ?? defaultDesignCustomization()
  if (customization.lighting.lights.some(light => light.id === id)) throw new Error('Light ID already exists')
  const [x, z] = polygonCentroid(room.polygon)
  const surface = fixtureSurfaceAt(next, [x, z])
  const light: FixedLight = { id, roomId, name: room.name, position: [x, Math.max(surface.floor, surface.ceiling - .15), z], enabled: true, kelvin: 2700, lumens: 800 }
  return updateCustomization(next, { ...customization, lighting: { ...customization.lighting, lights: [...customization.lighting.lights, light] } })
}

export function updateFixedLight(snapshot: ProjectSnapshot, id: string, patch: Partial<FixedLight>): EditorSnapshot {
  const next = ensureEditor(snapshot), customization = next.customization ?? defaultDesignCustomization()
  const original = customization.lighting.lights.find(light => light.id === id)
  if (!original) throw new Error('Unknown light')
  const updated = { ...original, ...patch, ...(patch.name !== undefined ? { name: requireName(patch.name) } : {}) }
  return updateCustomization(next, { ...customization, lighting: { ...customization.lighting, lights: customization.lighting.lights.map(light => light.id === id ? updated : light) } })
}

export function removeFixedLight(snapshot: ProjectSnapshot, id: string): EditorSnapshot {
  const next = ensureEditor(snapshot), customization = next.customization ?? defaultDesignCustomization()
  if (!customization.lighting.lights.some(light => light.id === id)) throw new Error('Unknown light')
  return updateCustomization(next, { ...customization, lighting: { ...customization.lighting, lights: customization.lighting.lights.filter(light => light.id !== id) } })
}

export function selectArchitecture(snapshot: ProjectSnapshot, id: string): EditorSnapshot {
  const next = ensureEditor(snapshot)
  if (!next.editor.architectures.some(item => item.id === id)) throw new Error('Unknown architecture')
  return materialize({ ...next, editor: { ...next.editor, activeArchitectureId: id } })
}
export function duplicateArchitecture(snapshot: ProjectSnapshot, id: string, name: string): EditorSnapshot {
  const next = ensureEditor(snapshot)
  requireId(id)
  if (next.editor.architectures.some(item => item.id === id)) throw new Error('Architecture ID already exists')
  const architecture = { ...structuredClone(getActiveArchitecture(next)), id, name: requireName(name) }
  return materialize({ ...next, editor: { ...next.editor, activeArchitectureId: id, architectures: [...next.editor.architectures, architecture] } })
}
export function renameArchitecture(snapshot: ProjectSnapshot, id: string, name: string): EditorSnapshot {
  const next = ensureEditor(snapshot), architecture = next.editor.architectures.find(item => item.id === id)
  if (!architecture) throw new Error('Unknown architecture')
  return replaceArchitecture(next, { ...architecture, name: requireName(name) })
}
export function selectLayout(snapshot: ProjectSnapshot, id: string): EditorSnapshot {
  const next = ensureEditor(snapshot), architecture = getActiveArchitecture(next)
  if (!architecture.layouts.some(item => item.id === id)) throw new Error('Unknown layout')
  return replaceArchitecture(next, { ...architecture, activeLayoutId: id })
}
export function duplicateLayout(snapshot: ProjectSnapshot, id: string, name: string): EditorSnapshot {
  const next = ensureEditor(snapshot), architecture = getActiveArchitecture(next)
  requireId(id)
  if (architecture.layouts.some(item => item.id === id)) throw new Error('Layout ID already exists')
  const layout = { ...structuredClone(getActiveLayout(next)), id, name: requireName(name) }
  return replaceArchitecture(next, { ...architecture, activeLayoutId: id, layouts: [...architecture.layouts, layout] })
}

function initialAngles([pitch, rotation, roll]: Orientation = [0, 0, 0]) {
  return { rotation, ...(pitch ? { pitch } : {}), ...(roll ? { roll } : {}) }
}

/** A trial always branches from the current layout. A fitted slot retains
 * its physical envelope and lock even when the new model is movable. */
export function tryModelInCopy(snapshot: ProjectSnapshot, layoutId: string, name: string, assetId: string,
  target: { replaceId: string } | { addId: string; roomId: string }): EditorSnapshot {
  const asset = snapshot.assets.find(entry => entry.id === assetId)
  if (!asset) throw new Error('Unknown trial model')
  const copy = duplicateLayout(snapshot, layoutId, name)
  if ('addId' in target) return addFixture(copy, asset.id, target.addId, target.roomId)
  const original = copy.fixtures.find(item => item.id === target.replaceId)
  const previous = copy.assets.find(entry => entry.id === original?.assetId)
  if (!original || !previous || previous.id === asset.id) throw new Error('Select a different model')
  const fixed = !isFixtureMovable(original, previous)
  const drop = !fixed && pendantDrop(asset)
  const angles = initialAngles(fixed ? undefined : asset.defaultOrientation)
  const height = fixtureDimensions(angles, asset.dimensions)[1]
  const [x, , z] = original.position
  const rug = !fixed && isMonsteraRug(asset)
  const replacement: Fixture = {
    id: original.id, roomId: original.roomId, ...angles, rotation: original.rotation,
    position: drop ? [x, fixtureSurfaceAt(copy, [x, z]).ceiling - height, z]
      : rug ? [x, fixtureSurfaceAt(copy, [x, z]).floor + floorFinishOffset, z] : original.position,
    assetId: asset.id, label: asset.label, evidence: asset.evidence, placementStatus: 'estimated',
    mobility: fixed ? 'fixed' : getAssetMobility(asset),
    ...(fixed ? { dimensions: original.dimensions ?? [...previous.dimensions] as Fixture['dimensions'] } : {}),
    ...(asset.light ? { light: structuredClone(asset.light) } : {}),
  }
  if (drop || rug) validatePosition(copy, replacement.position, asset.id, height)
  return replaceFixtures(copy, copy.fixtures.map(item => item === original ? replacement : item))
}

export function renameLayout(snapshot: ProjectSnapshot, id: string, name: string): EditorSnapshot {
  const next = ensureEditor(snapshot), architecture = getActiveArchitecture(next)
  if (!architecture.layouts.some(item => item.id === id)) throw new Error('Unknown layout')
  return replaceArchitecture(next, { ...architecture, layouts: architecture.layouts.map(item => item.id === id ? { ...item, name: requireName(name) } : item) })
}

/** Inclusive polygon containment for concave rooms and the stepped perimeter. */
export const pointInPolygon = pointInEditorPolygon

export function fixtureSurfaceAt(snapshot: ProjectSnapshot, point: Point2D) {
  const region = snapshot.apartment.floorRegions?.find(region => pointInPolygon(point, region.polygon))
  return { floor: region?.floorElevation ?? snapshot.geometry.floor.elevation, ceiling: region?.ceilingElevation ?? snapshot.geometry.ceiling.elevation }
}

function validatePosition(snapshot: ProjectSnapshot, position: Fixture['position'], assetId: string, fittedHeight?: number) {
  if (position.length !== 3 || !position.every(Number.isFinite)) throw new Error('Invalid position')
  const surface = fixtureSurfaceAt(snapshot, [position[0], position[2]])
  if (position[1] < surface.floor - epsilon) throw new Error('Object extends below the floor')
  if (!pointInPolygon([position[0], position[2]], snapshot.apartment.perimeter)) throw new Error('Object must stay inside the apartment')
  if (snapshot.apartment.floorOpenings?.some(opening => pointInPolygon([position[0], position[2]], opening.polygon))) throw new Error('Object must stay outside the stair opening')
  const asset = snapshot.assets.find(item => item.id === assetId)
  if (!asset) throw new Error('Unknown asset')
  if (position[1] + (fittedHeight ?? asset.dimensions[1]) > surface.ceiling + epsilon) throw new Error('Object extends above the ceiling')
}

function requireMovable(snapshot: ProjectSnapshot, fixture: Fixture) {
  if (!isFixtureMovable(fixture, snapshot.assets.find(asset => asset.id === fixture.assetId))) throw new Error('Fixed objects cannot be rearranged')
}

/** Floor-standing objects stay on the floor, suspended lights at the ceiling,
 * and raised objects (for example wall art) rotate around their centre. */
export function orientFixture(snapshot: ProjectSnapshot, id: string, pitch: number, roll: number): EditorSnapshot {
  const next = ensureEditor(snapshot)
  const original = next.fixtures.find(item => item.id === id)
  const asset = next.assets.find(item => item.id === original?.assetId)
  if (!original || !asset) throw new Error('Unknown object')
  requireMovable(next, original)
  if ((original.pitch ?? 0) === pitch && (original.roll ?? 0) === roll) return next
  const updated = { ...original }
  if (pitch === 0) delete updated.pitch
  else updated.pitch = pitch
  if (roll === 0) delete updated.roll
  else updated.roll = roll
  const [x, y, z] = original.position
  const { floor, ceiling } = fixtureSurfaceAt(next, [x, z])
  const before = fixtureDimensions(original, asset.dimensions)[1]
  const height = fixtureDimensions(updated, asset.dimensions)[1]
  // Legacy placements leave a 15 mm allowance above the slab.
  const bottom = pendantDrop(asset, original) ? ceiling - height
    : Math.abs(y - floor) <= .015 + epsilon ? y : y + (before - height) / 2
  updated.position = [x, Number(bottom.toFixed(9)), z]
  return replaceFixtures(next, next.fixtures.map(item => item === original ? updated : item))
}

export function updateFixture(snapshot: ProjectSnapshot, id: string, patch: FixtureEdit): EditorSnapshot {
  const next = ensureEditor(snapshot), original = next.fixtures.find(item => item.id === id)
  if (!original) throw new Error('Unknown object')
  if (patch.position !== undefined || patch.rotation !== undefined || patch.roomId !== undefined) requireMovable(next, original)
  if (patch.rotation !== undefined && !Number.isFinite(patch.rotation)) throw new Error('Invalid rotation')
  let roomId = patch.roomId ?? original.roomId
  const asset = next.assets.find(item => item.id === original.assetId)
  let drop = asset && pendantDrop(asset, original)
  if (patch.position) {
    if (drop) {
      // A horizontal drag follows the local ceiling. Editing Y shortens or
      // lengthens the cord while the rose stays attached to that ceiling.
      const [x, y, z] = patch.position
      if (!Number.isFinite(y)) throw new Error('Invalid position')
      const { ceiling } = fixtureSurfaceAt(next, [x, z])
      const tilted = original.pitch || original.roll
      if (!tilted && Math.abs(y - original.position[1]) > epsilon) drop = Number((ceiling - y).toFixed(9))
      if (!validDrop(drop)) throw new Error('Pendant drop outside the available cord length')
      const height = tilted && asset ? fixtureDimensions(original, asset.dimensions)[1] : drop
      patch = { ...patch, position: [x, Number((ceiling - height).toFixed(9)), z] }
    }
    // Only an explicit horizontal move of a floor-standing object follows a
    // regional change. Loading variants and intentionally raised objects do not.
    if (!drop && next.apartment.floorRegions?.length && patch.position && patch.position[1] === original.position[1]
      && (patch.position[0] !== original.position[0] || patch.position[2] !== original.position[2])) {
      const [x, y, z] = patch.position
      const from = fixtureSurfaceAt(next, [original.position[0], original.position[2]]).floor
      const to = fixtureSurfaceAt(next, [x, z]).floor
      // Preserve the finish above the structural slab when dragging furniture.
      if (from !== to && Math.abs(y - from) < .01) {
        patch = { ...patch, position: [x, to + (y - from), z] }
      }
    }
    if (patch.roomId === undefined) roomId = next.apartment.rooms.find(room => pointInPolygon([patch.position![0], patch.position![2]], room.polygon))?.id ?? roomId
  }
  if (!next.apartment.rooms.some(room => room.id === roomId)) throw new Error('Unknown room')
  const updated: Fixture = { ...original, ...patch, roomId,
    ...(patch.label !== undefined ? { label: requireName(patch.label) } : {}),
    ...(patch.position ? { position: [...patch.position] as Fixture['position'] } : {}),
    ...(patch.rotation !== undefined ? { rotation: ((patch.rotation % fullTurn) + fullTurn) % fullTurn } : {}),
  }
  if (drop && asset && patch.position) {
    if (drop === asset.dimensions[1]) delete updated.dimensions
    else updated.dimensions = [asset.dimensions[0], drop, asset.dimensions[2]]
  }
  if (patch.position && asset) validatePosition(next, updated.position, asset.id, fixtureDimensions(updated, asset.dimensions)[1])
  return replaceFixtures(next, next.fixtures.map(item => item.id === id ? updated : item))
}
export function addFixture(snapshot: ProjectSnapshot, assetId: string, id: string, roomId = snapshot.apartment.rooms[0].id, position?: Fixture['position']): EditorSnapshot {
  const next = ensureEditor(snapshot), asset = next.assets.find(item => item.id === assetId), room = next.apartment.rooms.find(item => item.id === roomId)
  requireId(id)
  if (!asset || !room || next.fixtures.some(item => item.id === id)) throw new Error('Invalid object instance')
  if (getAssetMobility(asset) !== 'movable') throw new Error('Fixed objects cannot be added as furniture')
  const [x, z] = position ? [position[0], position[2]] : polygonCentroid(room.polygon)
  const { floor, ceiling } = fixtureSurfaceAt(next, [x, z])
  const drop = pendantDrop(asset)
  const angles = initialAngles(asset.defaultOrientation)
  const height = fixtureDimensions(angles, asset.dimensions)[1]
  const base = isMonsteraRug(asset) ? floor + floorFinishOffset : floor
  const placement: Fixture['position'] = position ? [...position] : [x, drop ? ceiling - height : base, z]
  const length = drop && (angles.pitch || angles.roll ? drop : Number((ceiling - placement[1]).toFixed(9)))
  if (length !== undefined && !validDrop(length)) throw new Error('Pendant drop outside the available cord length')
  const fixture: Fixture = { id, assetId, roomId, label: asset.label, position: placement, ...angles, evidence: asset.evidence, placementStatus: 'estimated', mobility: getAssetMobility(asset), ...(asset.light ? { light: structuredClone(asset.light) } : {}) }
  if (length && length !== drop) fixture.dimensions = [asset.dimensions[0], length, asset.dimensions[2]]
  validatePosition(next, placement, assetId, fixtureDimensions(fixture, asset.dimensions)[1])
  return replaceFixtures(next, [...next.fixtures, fixture])
}
export function removeFixture(snapshot: ProjectSnapshot, id: string): EditorSnapshot {
  const fixture = snapshot.fixtures.find(item => item.id === id)
  if (!fixture) throw new Error('Unknown object')
  requireMovable(snapshot, fixture)
  return replaceFixtures(snapshot, snapshot.fixtures.filter(item => item.id !== id))
}
export function duplicateFixture(snapshot: ProjectSnapshot, sourceId: string, id: string): EditorSnapshot {
  const original = snapshot.fixtures.find(item => item.id === sourceId)
  requireId(id)
  if (!original || snapshot.fixtures.some(item => item.id === id)) throw new Error('Invalid object instance')
  requireMovable(snapshot, original)
  // Preserve the valid position. The selected duplicate can immediately be
  // dragged; blindly offsetting it could place it outside the stepped plan.
  return replaceFixtures(snapshot, [...snapshot.fixtures, { ...structuredClone(original), id }])
}
export function rotateFixture(snapshot: ProjectSnapshot, id: string, radians: number): EditorSnapshot {
  const fixture = snapshot.fixtures.find(item => item.id === id)
  if (!fixture) throw new Error('Unknown object')
  return updateFixture(snapshot, id, { rotation: fixture.rotation + radians })
}

function segmentInsidePolygon(from: Point2D, to: Point2D, polygon: Point2D[], inside = true) {
  if (pointInPolygon(from, polygon) !== inside || pointInPolygon(to, polygon) !== inside) return false
  const dx = to[0] - from[0], dz = to[1] - from[1]
  const cuts = [0, 1]
  polygon.forEach((a, index) => {
    const b = polygon[(index + 1) % polygon.length], ex = b[0] - a[0], ez = b[1] - a[1]
    const denominator = dx * ez - dz * ex
    if (Math.abs(denominator) < epsilon) return
    const ax = a[0] - from[0], az = a[1] - from[1]
    const t = (ax * ez - az * ex) / denominator, u = (ax * dz - az * dx) / denominator
    if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t)
  })
  cuts.sort((a, b) => a - b)
  return cuts.slice(1).every((cut, index) => {
    const midpoint = (cuts[index] + cut) / 2
    return pointInPolygon([from[0] + midpoint * dx, from[1] + midpoint * dz], polygon) === inside
  })
}
export function addPartition(snapshot: ProjectSnapshot, input: PartitionInput): EditorSnapshot {
  const next = ensureEditor(snapshot), architecture = getActiveArchitecture(next)
  requireId(input.id)
  const wall = WallSchema.parse({ ...input, kind: 'interior', estimated: true })
  if (!segmentInsidePolygon(wall.from, wall.to, next.apartment.perimeter)) throw new Error('Partition must stay inside the apartment')
  const regions = next.apartment.floorRegions
  const region = regions?.find(region => segmentInsidePolygon(wall.from, wall.to, region.polygon))
  if (regions?.length && !region) throw new Error('Partition crosses different floor regions')
  const base = region?.floorElevation ?? 0
  const ceiling = region?.ceilingElevation ?? next.geometry.ceiling.elevation
  if (region) wall.baseElevation = base
  if (wallLength(wall) < .2 || wall.thickness < .05 || wall.thickness > .5 || wall.height + base > ceiling) throw new Error('Invalid partition dimensions')
  if (next.apartment.floorOpenings?.some(opening => !segmentInsidePolygon(wall.from, wall.to, opening.polygon, false))) throw new Error('Partition crosses a stair opening')
  return replaceArchitecture(next, { ...architecture, partitionWallIds: [...architecture.partitionWallIds, wall.id], apartment: { ...architecture.apartment, walls: [...architecture.apartment.walls, wall] } })
}
export function removePartition(snapshot: ProjectSnapshot, id: string): EditorSnapshot {
  const next = ensureEditor(snapshot), architecture = getActiveArchitecture(next)
  if (!architecture.partitionWallIds.includes(id)) throw new Error('Only editor partitions can be removed')
  if ([...next.apartment.doors, ...next.apartment.windows].some(opening => opening.wallId === id)) throw new Error('Partition has openings')
  return replaceArchitecture(next, { ...architecture, partitionWallIds: architecture.partitionWallIds.filter(item => item !== id), apartment: { ...architecture.apartment, walls: architecture.apartment.walls.filter(item => item.id !== id) }, layouts: architecture.layouts.map(layout => {
    if (!layout.customization || !(id in layout.customization.wallColors)) return layout
    const wallColors = { ...layout.customization.wallColors }
    delete wallColors[id]
    return { ...layout, customization: { ...layout.customization, wallColors } }
  }) })
}
