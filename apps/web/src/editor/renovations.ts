import { defaultDesignCustomization, type DesignCustomization, type ProjectSnapshot, type Renovations } from '@t3-designer/scene-schema'
import { canFitWardrobe } from '../lib/wardrobe-slot.ts'
import { duplicateLayout, getActiveArchitecture, updateCustomization } from './model.ts'

/** Only propose work on the original fitted slots. A trial replacement can
 * occupy the same position while supplying completely different geometry. */
export function availableRenovations(scene: ProjectSnapshot): Renovations {
  if (scene.apartment.id !== 't3-visit') return {}
  const has = (id: string, assetId: string) => scene.fixtures.some(item =>
    item.id === id && item.assetId === assetId && !!item.dimensions)
  return {
    ...(has('b-mirror', 'wall-mirror') && { backlitMirror: true }),
    ...(has('b-vanity', 'bathroom-vanity') && { bathroomTerrazzo: true }),
    ...(has('k-sink', 'sink-cabinet') && has('k-drawers', 'base-cabinet') &&
      has('k-south-cabinet', 'base-cabinet') && has('k-oven', 'oven-cooktop') && { kitchenTerrazzo: true }),
    ...(canFitWardrobe(scene) && { wardrobe: true }),
  }
}

export type Proposal = { renovations: Renovations; floors: DesignCustomization['floors'] }

/** One undo step, leaving the measured architecture and all existing layouts intact. */
export function applyRenovation(scene: ProjectSnapshot, id: string, label: string, proposal: Proposal) {
  const names = new Set(getActiveArchitecture(scene).layouts.map(layout => layout.name))
  let index = 1
  while (names.has(label + ' ' + index)) index++
  const copy = duplicateLayout(scene, id, label + ' ' + index)
  const base = copy.customization ?? defaultDesignCustomization()
  return updateCustomization(copy, {
    ...base, floors: { ...base.floors, ...proposal.floors }, renovations: proposal.renovations,
  })
}

/** A session draft belongs to one architecture and one complete layout. */
export type RenovationDraft = {
  id: string
  fittings: Renovations
  surfaces: Record<string, import('../private/studio/surfaces').Finish>
  prices: Record<string, number | null>
}
