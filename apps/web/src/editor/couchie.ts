import { couchieMode, isCouchieWineUrl } from '@t3-designer/asset-schema'
import { getAssetMobility, isFixtureMovable, type Asset, type Fixture, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { syncActiveScene } from './model.ts'

function configuration(asset: Asset) {
  // Early project imports retained the exact product name and dimensions
  // but no product link. Never infer a configuration from a size alone.
  if (!asset.evidence?.split(/\s+/).some(isCouchieWineUrl) && !/^Couchie Wine(?:$| · )/i.test(asset.label)) return
  if (getAssetMobility(asset) === 'movable') return couchieMode(asset.dimensions)
}

export function couchieOptions(scene: ProjectSnapshot, fixture: Fixture) {
  const current = scene.assets.find(item => item.id === fixture.assetId)
  if (!current || !isFixtureMovable(fixture, current) || !configuration(current)) return []
  if (fixture.dimensions && couchieMode(fixture.dimensions) !== configuration(current)) return []
  return (['sofa', 'lounge', 'single', 'double'] as const).flatMap(mode => {
    const asset = mode === configuration(current) ? current : scene.assets.find(item => configuration(item) === mode)
    return asset ? [{ mode, asset }] : []
  })
}

export function configureCouchie(scene: ProjectSnapshot, fixtureId: string, assetId: string) {
  const source = scene.fixtures.find(item => item.id === fixtureId)
  const asset = source && couchieOptions(scene, source).find(item => item.asset.id === assetId)?.asset
  if (!source || !asset) throw new Error('Unavailable sofa configuration')
  if (source.assetId === assetId) return scene
  const fixtures = scene.fixtures.map(item => {
    if (item !== source) return item
    const next = { ...item, assetId, label: asset.label, placementStatus: 'estimated' as const }
    // Match the back edge used by the interactive walkthrough. Expanding
    // a couch along a wall should open the mattress into the room.
    const original = scene.assets.find(candidate => candidate.id === item.assetId)!
    const offset = (asset.dimensions[2] - original.dimensions[2]) / 2
    if (offset && !item.pitch && !item.roll) {
      const [x, y, z] = item.position
      next.position = [x + Math.sin(item.rotation) * offset, y, z + Math.cos(item.rotation) * offset]
    }
    // A previous envelope must not stretch the replacement cushions.
    delete next.dimensions
    return next
  })
  return syncActiveScene({ ...scene, fixtures })
}
