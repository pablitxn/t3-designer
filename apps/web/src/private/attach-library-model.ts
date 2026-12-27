import { assetConfiguration, type Asset } from '@t3-designer/asset-schema'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { modelOrientation } from '../lib/asset-versions'
import { pendantDefaults } from '../lib/pendant-light'
import { riceLampDefaults } from '../lib/rice-paper-lamp'
import { rugDefaults } from '../lib/monstera-rug'
import { mirrorDefaults } from '../editor/wall-mirror'
import { mutate } from './api'

/** Only the server-issued project reference belongs in a shared scene.
 * Personal notes and library URLs must not cross this boundary. */
export async function attachLibraryModel(projectId: string, scene: ProjectSnapshot, source: Asset) {
  const { asset } = await mutate<{ asset: { id: string; label: string; dimensions: [number, number, number]; url: string } }>(
    `/api/projects/${projectId}/assets`, { assetId: source.id })
  const orientation = modelOrientation(source)
  const defaultOrientation = orientation.some(Boolean) ? orientation : undefined
  const added: ProjectSnapshot['assets'][number] = {
    id: asset.id, label: asset.label, dimensions: asset.dimensions, url: asset.url,
    repoPath: `private/${asset.id}/model.glb`, evidence: 'Imported from your library',
    dimensionalStatus: 'estimated', mobility: 'movable',
    ...(defaultOrientation && { defaultOrientation }),
    ...pendantDefaults(source),
    ...riceLampDefaults(source),
    ...rugDefaults(source),
    ...mirrorDefaults(source),
    ...(assetConfiguration(source)?.product === 'couchie-wine'
      ? { evidence: 'Couchie Wine · https://couchies.eu/products/couchie?variant=52495204876626' } : {}),
  }
  // The server returns the same attachment when this revision is already in the project.
  const existing = scene.assets.find(entry => entry.id === asset.id)
  if (!existing) return { scene: { ...scene, assets: [...scene.assets, added] }, assetId: added.id }
  if (existing.defaultOrientation?.join() !== defaultOrientation?.join()) {
    // Existing placements own their angles. Only new instances inherit this change.
    const updated = { ...existing, defaultOrientation }
    return { scene: { ...scene, assets: scene.assets.map(item => item === existing ? updated : item) }, assetId: existing.id }
  }
  return { scene, assetId: existing.id }
}
