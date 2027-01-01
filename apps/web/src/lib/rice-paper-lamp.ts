import { hmRiceLampUrl, type Asset as LibraryAsset } from '@t3-designer/asset-schema'
import type { Asset, LightSource } from '@t3-designer/scene-schema'

// One movable point represents the three diffused bulbs within T3's light
// budget. Its preview flux is an illustrative setting.
export const ricePaperSource: LightSource = { enabled: true, kelvin: 2700, lumens: 32, offset: [0, .612, 0] }

export function riceLampDefaults(asset?: Pick<LibraryAsset, 'kind' | 'source'>) {
  if (asset?.kind !== 'floor-lamp' || asset.source.url !== hmRiceLampUrl) return
  const light = structuredClone(ricePaperSource)
  return { evidence: `H&M HOME · 1277534002 · ${hmRiceLampUrl}`, light }
}

/** A project attachment retains provenance and dimensions after a rename. */
export function isRiceLamp(asset?: Pick<Asset, 'dimensions' | 'evidence' | 'url'>) {
  if (!asset?.url?.startsWith('/api/projects/') || !asset.evidence?.split(/\s+/).includes(hmRiceLampUrl)) return false
  const [width, height, depth] = asset.dimensions
  return width === .369 && height === 1.214 && depth === .369
}
