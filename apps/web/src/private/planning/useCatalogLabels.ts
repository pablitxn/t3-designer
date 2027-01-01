import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { Fixture, ProjectSnapshot } from '@t3-designer/scene-schema'
import { assetLabel, roomLabel } from '../../i18n/workspace-labels'
import { fittedT3 } from '../../lib/fixture-sizing'
import type { CatalogAsset } from './model'

/** Match the editor's room names. Preserve a member's own labels. */
export function useCatalogLabels(scene: ProjectSnapshot | null) {
  const { t } = useTranslation('workspace')
  const apartment = scene?.apartment, catalog = scene?.assets
  return useMemo(() => {
    const installed = apartment && fittedT3(apartment)
    const assets = new Map(catalog?.map(asset => [asset.id, asset]))
    const rooms = apartment?.rooms.map(room => ({
      id: room.id, name: installed ? roomLabel(t, room.id) : room.name, source: room.name,
    })) ?? []
    function model(asset: CatalogAsset) {
      return assetLabel(t, asset.id, asset.label)
    }
    function object(entry: Fixture) {
      const asset = assets.get(entry.assetId)
      return asset?.label === entry.label ? model(asset) : entry.label
    }
    return { rooms, model, object }
  }, [apartment, catalog, t])
}
