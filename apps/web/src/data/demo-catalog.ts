import { AssetSchema, FixtureSchema, type Asset, type Fixture } from '@t3-designer/scene-schema'
import { assetCatalog, currentFixtures } from './current-state.ts'
import { publicAssetFile, publicAssets, type PublicAssetCategory, type PublicAssetId } from './public-assets.ts'
import { t3Apartment } from './t3.ts'

type DemoCatalogEntry = { fixture: Fixture; asset: Asset; previewUrl: string; category?: PublicAssetCategory; studioBackground?: string; source: 'apartment' | 'generated' }

function roomBounds(id: string) {
  const room = t3Apartment.rooms.find(room => room.id === id)!
  return {
    west: Math.min(...room.polygon.map(point => point[0])), east: Math.max(...room.polygon.map(point => point[0])),
    north: Math.min(...room.polygon.map(point => point[1])), south: Math.max(...room.polygon.map(point => point[1])),
  }
}

const living = roomBounds('living'), bedroom = roomBounds('bedroom-1')
const study = roomBounds('bedroom-2'), closet = roomBounds('closet')
const deskX = (study.west + study.east) / 2
const [tableX, , tableZ] = currentFixtures.find(item => item.id === 'living-table')!.position
const printZ = currentFixtures.find(item => item.id === 'living-radiator')!.position[2]
// Fixture IDs are persisted in local layouts. Keep these original keys even
// when a new model revision replaces the default mesh for the same footprint.
const seeds: Record<PublicAssetId, { id: string; roomId: string; position: Fixture['position']; rotation: number }> = {
  strandmon: { id: 'demo-strandmon-v1', roomId: 'living', position: [living.west + .75, .015, living.north + 1.05], rotation: 0 },
  dyvlinge: { id: 'demo-dyvlinge-v2', roomId: 'living', position: [living.east - .8, .015, living.north + 1.2], rotation: 0 },
  fagelfjallet: { id: 'demo-fagelfjallet-v1', roomId: 'bedroom-1', position: [(bedroom.west + bedroom.east) / 2, .015, (bedroom.north + bedroom.south) / 2], rotation: 0 },
  klippan: { id: 'demo-klippan-v1', roomId: 'living', position: [living.east - .58, .015, living.north + 2.75], rotation: -Math.PI / 2 },
  gladom: { id: 'demo-gladom-v1', roomId: 'living', position: [living.east - 1.48, .015, living.north + 2.75], rotation: 0 },
  lisabo: { id: 'demo-lisabo-v1', roomId: 'living', position: [living.west + 1.28, .015, living.south - 1.24], rotation: 0 },
  kallax: { id: 'demo-kallax-v1', roomId: 'bedroom-2', position: [study.east - .32, .015, study.south - 1.10], rotation: -Math.PI / 2 },
  micke: { id: 'demo-micke-v1', roomId: 'bedroom-2', position: [deskX, .015, study.north + .62], rotation: 0 },
  marius: { id: 'demo-marius-v1', roomId: 'bedroom-2', position: [deskX + .15, .015, study.north + 1.25], rotation: 0 },
  hemnes: { id: 'demo-hemnes-v1', roomId: 'bedroom-1', position: [bedroom.west + .58, .015, bedroom.north + 1.03], rotation: 0 },
  ekrar: { id: 'demo-ekrar-v1', roomId: 'closet', position: [closet.east - .46, .015, (closet.north + closet.south) / 2], rotation: 0 },
  lomsk: { id: 'demo-lomsk-v1', roomId: 'bedroom-2', position: [study.west + .55, .015, study.north + 1.57], rotation: Math.PI / 2 },
  ps2026: { id: 'demo-ps2026-v1', roomId: 'bedroom-1', position: [bedroom.west + .57, .015, bedroom.north + 2.38], rotation: 0 },
  mammut: { id: 'demo-mammut-v1', roomId: 'bedroom-2', position: [deskX, .015, study.north + 2.12], rotation: 0 },
  monstera: { id: 'demo-monstera-v1', roomId: 'bedroom-1', position: [bedroom.east - .55, .015, bedroom.north + .78], rotation: 0 },
  sansevieria: { id: 'demo-sansevieria-v1', roomId: 'bedroom-2', position: [study.east - .40, .015, study.north + .56], rotation: 0 },
  rodalm: { id: 'demo-rodalm-v1', roomId: 'living', position: [living.west + .066, 1.17, printZ], rotation: Math.PI / 2 },
  fiskbo: { id: 'demo-fiskbo-v1', roomId: 'bedroom-2', position: [study.west + .056, 1.24, study.north + 1.57], rotation: Math.PI / 2 },
  elsystem: { id: 'demo-elsystem-v1', roomId: 'living', position: [living.west + 1.66, .011, living.north + 1.24], rotation: Math.PI / 2 },
  lohals: { id: 'demo-lohals-v1', roomId: 'bedroom-2', position: [deskX, .011, study.north + 1.75], rotation: 0 },
  varmblixt: { id: 'demo-varmblixt-v1', roomId: 'living', position: [tableX - .09, .015, tableZ - .055], rotation: 0 },
  parlhagg: { id: 'demo-parlhagg-v1', roomId: 'living', position: [tableX + .175, .015, tableZ - .01], rotation: 0 },
  konstrunda: { id: 'demo-konstrunda-v1', roomId: 'living', position: [tableX + .025, .015, tableZ + .21], rotation: 0 },
}

const generated: DemoCatalogEntry[] = publicAssets.map(product => {
  const revision = [...product.revisions].sort((a, b) => b.version - a.version)[0]
  const asset = AssetSchema.parse({
    id: revision.id, label: product.name, url: publicAssetFile(revision, 'model.glb'),
    dimensions: product.dimensions, dimensionalStatus: 'estimated', mobility: 'movable',
    evidence: `Product-derived draft · ${product.sourceUrl} · visual fidelity unverified${revision.needsCorrection ? ' · correction pending' : ''}`,
  })
  const fixture = FixtureSchema.parse({
    assetId: asset.id, label: asset.label,
    ...seeds[product.id], evidence: asset.evidence, placementStatus: 'estimated', mobility: 'movable',
  })
  return { fixture, asset, category: product.category, previewUrl: publicAssetFile(revision, 'preview.png'), studioBackground: product.studioBackground, source: 'generated' }
})

/** Published choices for the public arrangement editor. */
export const demoFixtureCatalog: DemoCatalogEntry[] = [
  ...currentFixtures.map(fixture => ({
    fixture, asset: assetCatalog.find(asset => asset.id === fixture.assetId)!,
    previewUrl: `/models/current/previews/${fixture.assetId}.png`, source: 'apartment' as const,
  })),
  ...generated,
]

export const demoAssets: Asset[] = [...assetCatalog, ...generated.map(entry => entry.asset)]
export const demoFixtures: Fixture[] = demoFixtureCatalog.map(entry => entry.fixture)

const furnishedProducts: PublicAssetId[] = [
  'strandmon', 'fagelfjallet', 'klippan', 'gladom', 'kallax', 'micke', 'marius',
  'hemnes', 'monstera', 'sansevieria', 'rodalm', 'elsystem',
]
const furnishedIds = new Set(furnishedProducts.map(product => seeds[product].id))
export const defaultDemoFixtures: Fixture[] = [
  ...currentFixtures,
  ...generated.map(entry => entry.fixture).filter(fixture => furnishedIds.has(fixture.id)),
]
