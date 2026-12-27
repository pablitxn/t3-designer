import { assetConfiguration, couchieModes, libraryKey, type Asset, type AssetMode, type CouchieMode } from '@t3-designer/asset-schema'
import { orientedDimensions, withinTurn, type Orientation } from '@t3-designer/scene-schema'

export function assetFamilyId(asset: Asset, assets: readonly Asset[]): string {
  const seen = new Set<string>()
  let current = asset
  while (current.parentAssetId && !seen.has(current.id)) {
    seen.add(current.id)
    const parent = assets.find(item => item.id === current.parentAssetId)
    if (!parent) return current.parentAssetId
    current = parent
  }
  return current.id
}

export type LibraryEntry = {
  key: string
  primary: Asset
  modes: { mode: CouchieMode; asset: Asset }[]
  versions: Asset[]
}

export function assetRevisions(entry: LibraryEntry, asset = entry.primary) {
  const mode = assetConfiguration(asset)?.mode
  return entry.versions.filter(item => assetConfiguration(item)?.mode === mode)
}

// Older libraries contain a second export of Laia with a baked quarter turn.
// Keep its exact file addressable without treating the mounting as a mode.
function bakedRoll(asset: Asset) {
  return assetConfiguration(asset)?.mode === 'horizontal' ? -Math.PI / 2 : 0
}

export function libraryOrientation(asset: Asset): Orientation {
  return asset.library?.orientation ?? [0, 0, bakedRoll(asset)]
}

export function modelOrientation(asset: Asset, [pitch, yaw, roll] = libraryOrientation(asset)): Orientation {
  return [pitch, yaw, withinTurn(roll - bakedRoll(asset))]
}

export function libraryDimensions(asset: Asset, orientation?: Orientation) {
  return orientedDimensions(asset.dimensions, modelOrientation(asset, orientation))
}

/** Prefer a matching authored still, including old exports of the same mirror.
 * The thumbnail never changes the selected file or the pinned revision. */
export function libraryStill(entry: LibraryEntry) {
  const asset = entry.primary
  const orientation = libraryOrientation(asset)
  if (!modelOrientation(asset, orientation).some(Boolean)) return asset.files.preview
  if (assetConfiguration(asset)?.product !== 'laia') return
  return entry.versions.find(item => (item.revision ?? 1) === (asset.revision ?? 1)
    && !modelOrientation(item, orientation).some(Boolean))?.files.preview
}

/** Revisions and physical configurations are independent axes. A project may
 * pin any revision, whereas the gallery initially shows the newest one. */
export function libraryEntries(assets: readonly Asset[], forPlacement = false): LibraryEntry[] {
  const groups = new Map<string, Map<AssetMode | undefined, Asset[]>>()
  for (const asset of assets) {
    const mode = assetConfiguration(asset)?.mode
    const key = mode || forPlacement ? libraryKey(asset) : 'family:' + assetFamilyId(asset, assets)
    const group = groups.get(key) ?? new Map<AssetMode | undefined, Asset[]>()
    const versions = group.get(mode) ?? []
    versions.push(asset)
    group.set(mode, versions)
    groups.set(key, group)
  }
  return [...groups].map(([key, group]) => {
    for (const versions of group.values()) {
      versions.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || (b.revision ?? 1) - (a.revision ?? 1))
    }
    const modes = couchieModes.flatMap(mode => {
      const asset = group.get(mode)?.[0]
      return asset ? [{ mode, asset }] : []
    })
    const versions = [...group.values()].flat()
    const first = group.get('vertical')?.[0] ?? modes[0]?.asset ?? versions[0]
    const primary = group.get(first.library?.preferredMode)?.[0] ?? first
    return { key, primary, modes, versions }
  })
}
