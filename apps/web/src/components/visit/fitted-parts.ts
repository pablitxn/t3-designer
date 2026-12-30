import type { WorktopInset } from '../../lib/worktop.ts'
import type { Asset, Fixture } from '@t3-designer/scene-schema'
import { glassScreen, towelWarmer, tray, vanity } from './bath-fittings.ts'
import { distributionBoard, radiator, shelves } from './fittings.ts'
import { cabinet, sink } from './kitchen.ts'
import { Parts } from './parts.ts'
import { toiletSuite } from './sanitary.ts'

export const slots: Record<string, string> = {
  'b-vanity': 'bathroom-vanity', 'b-towel': 'towel-rail', 'b-shower': 'shower-tray', 'b-glass': 'glass-block-screen', 'b-mirror': 'wall-mirror',
  'k-sink': 'sink-cabinet', 'k-upper': 'wall-cabinet', 'k-drawers': 'base-cabinet', 'k-south-cabinet': 'base-cabinet', 'k-prep': 'base-cabinet',
  'closet-rack': 'wall-cabinet', 'closet-slats': 'wall-cabinet', 'entry-electrics': 'electrical-panel', 'wc-toilet': 'toilet',
  'bedroom-1-radiator': 'radiator', 'bedroom-2-radiator': 'radiator', 'living-radiator': 'radiator',
}

export function fittedParts(fixture: Fixture, asset: Asset, cutaway: boolean, inset?: WorktopInset, kitchenTerrazzo = false, stepped = false) {
  const size = fixture.dimensions ?? asset.dimensions
  const p = new Parts(fixture)
  switch (fixture.assetId) {
    case 'radiator': radiator(p, size); break
    case 'toilet': toiletSuite(p); break
    case 'wall-mirror': p.box([0, size[1] / 2, 0], size, '#c0c4bb', 'chrome', .003); break
    case 'bathroom-vanity': vanity(p, size, fixture.position[1]); break
    case 'towel-rail': towelWarmer(p, size); break
    case 'glass-block-screen': glassScreen(p, size, cutaway); break
    case 'shower-tray': tray(p, size); break
    case 'electrical-panel': distributionBoard(p, size); break
    case 'wall-cabinet':
      if (fixture.id.startsWith('closet-')) shelves(p, size, fixture.id === 'closet-slats', cutaway)
      else cabinet(p, size, false, true, false, stepped ? 'paired' : undefined)
      break
    case 'base-cabinet': cabinet(p, size, fixture.id === 'k-drawers', false, kitchenTerrazzo, fixture.id === 'k-prep' ? 'right' : undefined); break
    case 'sink-cabinet': {
      if (!inset) return null
      const [w, , d] = asset.dimensions
      sink(p, size, [inset[0] * size[0] / w, inset[1] * size[2] / d], kitchenTerrazzo, inset[2])
    }
  }
  return p
}
