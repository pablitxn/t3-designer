import { isMonsteraUrl, monsteraUrl, type Asset as LibraryAsset } from '@t3-designer/asset-schema'
import type { Asset, Fixture } from '@t3-designer/scene-schema'

/** Preserve the source across project-scoped attachment IDs and local renames. */
export function rugDefaults(asset?: Pick<LibraryAsset, 'kind' | 'source'>) {
  if (asset?.kind !== 'rug' || !isMonsteraUrl(asset.source.url)) return
  return { evidence: `Lorena Canals · C-MONSTERA · ${monsteraUrl}` }
}

export function isMonsteraRug(asset?: Pick<Asset, 'url' | 'evidence' | 'dimensions'>, fixture?: Pick<Fixture, 'dimensions'>) {
  if (!asset?.url?.startsWith('/api/projects/') || !asset.evidence?.split(/\s+/).includes(monsteraUrl)) return false
  const [width, height, depth] = asset.dimensions
  return width === 1.2 && height === .015 && depth === 1.6
    && (!fixture?.dimensions || fixture.dimensions.every((size, i) => size === asset.dimensions[i]))
}
