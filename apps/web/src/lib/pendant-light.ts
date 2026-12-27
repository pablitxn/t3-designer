import { isOraneUrl, oraneDrop, oraneUrl, type Asset as LibraryAsset } from '@t3-designer/asset-schema'
import type { Asset, Fixture, LightSource } from '@t3-designer/scene-schema'

// Scene exposure and a nearby open weave need a restrained preview source.
// This is an appearance setting, independent of the socket wattage.
export const pendantLumens = 14
export const oraneSource: LightSource = { enabled: true, kelvin: 2700, lumens: pendantLumens, offset: [0, .0475, 0] }

// Keep the canonical product reference in the project, without tracking
// parameters, account-specific library IDs or a dependency on editable labels.
export function pendantDefaults(source?: Pick<LibraryAsset, 'kind' | 'source'>) {
  if (source?.kind !== 'pendant-light' || !isOraneUrl(source.source.url)) return
  const light = structuredClone(oraneSource)
  return { evidence: `Atmosphera Orane · 202688 · ${oraneUrl}`, light }
}

export function validDrop(value: number) {
  return value >= oraneDrop.min && value <= oraneDrop.max
}

export const dropStep = .05

// A manually entered length can leave less than a full step available.
export function pendantSteps(drop: number) {
  return {
    shorter: Math.min(dropStep, drop - oraneDrop.min),
    longer: Math.min(dropStep, oraneDrop.max - drop),
  }
}

/** Match only the authored pendant. A fitted slot with a different footprint
 * continues to use the normal whole-object scaling rules. */
export function pendantDrop(asset: Pick<Asset, 'dimensions'> & Partial<Pick<Asset, 'url' | 'evidence'>>, fixture?: Pick<Fixture, 'dimensions'>) {
  if (!asset.url?.startsWith('/api/projects/') || !asset.evidence?.split(/\s+/).includes(oraneUrl)) return
  const [width, height, depth] = fixture?.dimensions ?? asset.dimensions
  if (width === .78 && depth === .78 && validDrop(height) && asset.dimensions[0] === .78
    && asset.dimensions[2] === .78 && validDrop(asset.dimensions[1])) return height
}
