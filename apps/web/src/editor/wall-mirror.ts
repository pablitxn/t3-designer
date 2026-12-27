import { isLaiaUrl, laiaOrientation, laiaUrl, type Asset as LibraryAsset } from '@t3-designer/asset-schema'
import { getAssetMobility, isFixtureMovable, type Asset, type Fixture, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { fixtureInspection, orientFixture } from './model.ts'

export function mirrorDefaults(source?: Pick<LibraryAsset, 'kind' | 'source'>) {
  if (source?.kind === 'wall-mirror' && isLaiaUrl(source.source.url)) {
    return { evidence: `Atmosphera Laia · ${laiaUrl}` }
  }
}

// Historical projects can contain a horizontally exported copy of the GLB.
function orientation(asset: Asset) {
  if (!asset.url.startsWith('/api/projects/') || !asset.evidence.split(/\s+/).includes(laiaUrl)) return
  return laiaOrientation(asset.dimensions)
}

export function mirrorMount(snapshot: ProjectSnapshot, fixture: Fixture) {
  const asset = snapshot.assets.find(item => item.id === fixture.assetId)
  if (!asset || fixture.dimensions || !isFixtureMovable(fixture, asset)) return
  const baked = orientation(asset)
  if (!baked) return
  const bakedRoll = baked === 'horizontal' ? -Math.PI / 2 : 0
  const target = Math.abs(Math.cos((fixture.roll ?? 0) + bakedRoll)) > .5 ? 'horizontal' : 'vertical'
  return { baked, bakedRoll, target } as const
}

/** Resolve old inspection links only when the two historical files are unambiguous. */
export function inspectPlacement(snapshot: ProjectSnapshot, hash: string) {
  return fixtureInspection(snapshot, hash, item => {
    const mount = mirrorMount(snapshot, item)
    if (!mount || snapshot.assets.some(asset => asset.id !== item.assetId && orientation(asset) === mount.baked)) return
    const other = mount.baked === 'vertical' ? 'horizontal' : 'vertical'
    const matches = snapshot.assets.filter(asset => orientation(asset) === other && getAssetMobility(asset) === 'movable')
    return matches.length === 1 ? matches[0].id : undefined
  })
}

/** Inspection shortcut. Reuse the same object and placement transform as the editor. */
export function rehangMirror(snapshot: ProjectSnapshot, id: string) {
  const original = snapshot.fixtures.find(item => item.id === id)
  const mount = original && mirrorMount(snapshot, original)
  if (!mount) throw new Error('No matching mirror orientation')
  return orientFixture(snapshot, id, 0, (mount.target === 'horizontal' ? -Math.PI / 2 : 0) - mount.bakedRoll)
}
