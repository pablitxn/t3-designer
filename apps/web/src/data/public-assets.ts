type FurnitureId = 'klippan' | 'gladom' | 'lisabo' | 'kallax' | 'micke' | 'marius' | 'hemnes' | 'ekrar'
type CollectionId = 'lomsk' | 'ps2026' | 'mammut' | 'monstera' | 'sansevieria' | 'rodalm' | 'fiskbo' | 'elsystem' | 'lohals' | 'varmblixt' | 'parlhagg' | 'konstrunda'
export type PublicAssetId = 'strandmon' | 'dyvlinge' | 'fagelfjallet' | FurnitureId | CollectionId
export const publicAssetCategories = ['furniture', 'plants', 'art', 'rugs', 'decor'] as const
export type PublicAssetCategory = typeof publicAssetCategories[number]
export type PublicAssetRevision = {
  id: `${PublicAssetId}-v1` | `${Exclude<PublicAssetId, CollectionId>}-v2` | 'dyvlinge-v3'
  version: number
  createdAt: string
  needsCorrection: boolean
  contactShadow?: boolean
}
export type PublicAsset = {
  id: PublicAssetId
  category: PublicAssetCategory
  name: string
  dimensions: [number, number, number]
  sourceUrl: string
  sourceCheckedAt: string
  studioBackground?: string
  revisions: PublicAssetRevision[]
}

function furniture(id: FurnitureId, dimensions: PublicAsset['dimensions'], slug: string, studioBackground = '#e4dfd7'): PublicAsset {
  return {
    id, category: 'furniture', name: id.toUpperCase(), dimensions, sourceUrl: `https://www.ikea.com/es/es/p/${slug}/`,
    sourceCheckedAt: '2026-12-13', studioBackground,
    revisions: [
      { id: `${id}-v2`, version: 2, createdAt: '2026-12-13T00:00:00.000Z', needsCorrection: false, contactShadow: true },
      { id: `${id}-v1`, version: 1, createdAt: '2026-12-13T00:00:00.000Z', needsCorrection: false },
    ],
  }
}

function collectionItem(id: CollectionId, name: string, category: PublicAssetCategory,
  dimensions: PublicAsset['dimensions'], slug: string, studioBackground: string): PublicAsset {
  return {
    id, name, category, dimensions, studioBackground, sourceUrl: `https://www.ikea.com/es/es/p/${slug}/`,
    sourceCheckedAt: '2026-12-13',
    revisions: [{ id: `${id}-v1`, version: 1, createdAt: '2026-12-13T00:04:00.000Z', needsCorrection: false, contactShadow: true }],
  }
}

/** Deliberately curated demo records, independent of private workshop APIs and IDs.
 * Files and dimension evidence are archived in public/demo-assets/catalog.json.
 * A revision is a saved asset version, not an internal generation attempt.
 */
export const publicAssets: PublicAsset[] = [
  {
    id: 'strandmon', category: 'furniture', name: 'STRANDMON', dimensions: [.82, 1.01, .96],
    sourceCheckedAt: '2026-10-03',
    sourceUrl: 'https://www.ikea.com/es/es/p/strandmon-sillon-orejero-nordvalla-gris-oscuro-20343224/',
    revisions: [
      { id: 'strandmon-v2', version: 2, createdAt: '2026-12-12T20:29:25.000Z', needsCorrection: false },
      { id: 'strandmon-v1', version: 1, createdAt: '2026-10-03T20:01:43.363Z', needsCorrection: false },
    ],
  },
  {
    id: 'dyvlinge', category: 'furniture', name: 'DYVLINGE', dimensions: [.63, .68, .75],
    sourceCheckedAt: '2026-10-03',
    sourceUrl: 'https://www.ikea.com/es/en/p/dyvlinge-swivel-easy-chair-kelinge-beige-00623862/',
    revisions: [
      { id: 'dyvlinge-v3', version: 3, createdAt: '2026-12-12T20:29:25.000Z', needsCorrection: true },
      { id: 'dyvlinge-v2', version: 2, createdAt: '2026-10-03T21:15:27.417Z', needsCorrection: true },
      { id: 'dyvlinge-v1', version: 1, createdAt: '2026-10-03T20:45:40.210Z', needsCorrection: false },
    ],
  },
  {
    id: 'fagelfjallet', category: 'furniture', name: 'FÅGELFJÄLLET', dimensions: [1.52, 1.01, 2.07],
    sourceCheckedAt: '2026-10-03',
    sourceUrl: 'https://www.ikea.com/es/en/p/fagelfjallet-bed-frame-off-white-20607154/',
    revisions: [
      { id: 'fagelfjallet-v2', version: 2, createdAt: '2026-12-12T20:29:25.000Z', needsCorrection: false },
      { id: 'fagelfjallet-v1', version: 1, createdAt: '2026-10-03T20:20:35.317Z', needsCorrection: false },
    ],
  },
  furniture('klippan', [1.8, .66, .88], 'klippan-sofa-2-plazas-vissle-gris-s79010614'),
  furniture('gladom', [.45, .53, .45], 'gladom-mesa-bandeja-gris-verdoso-oscuro-70578451'),
  furniture('lisabo', [1.4, .74, .78], 'lisabo-mesa-chapa-fresno-70294339', '#c1c6bf'),
  furniture('kallax', [.765, .765, .39], 'kallax-estanteria-blanco-20275814', '#939d9e'),
  furniture('micke', [1.05, .75, .5], 'micke-escritorio-blanco-80213074', '#939d9e'),
  furniture('marius', [.4, .45, .4], 'marius-taburete-negro-10135659'),
  furniture('hemnes', [.46, .7, .35], 'hemnes-mesita-noche-verde-grisaceo-tinte-marron-claro-50610739'),
  furniture('ekrar', [.63, 1.69, .63], 'ekrar-perchero-blanco-10415594', '#939d9e'),
  collectionItem('lomsk', 'IKEA PS LÖMSK', 'furniture', [.59, .82, .62], 'ikea-ps-lomsk-sillon-giratorio-infantil-blanco-beige-rojo-30609237', '#a7beba'),
  collectionItem('ps2026', 'IKEA PS 2026', 'furniture', [.5, .71, .4], 'ikea-ps-2026-mesa-auxiliar-rojo-oscuro-80621067', '#ebdfd2'),
  collectionItem('mammut', 'MAMMUT', 'furniture', [.35, .3, .35], 'mammut-taburete-infantil-interior-exterior-amarillo-20382324', '#afbec6'),
  collectionItem('monstera', 'MONSTERA', 'plants', [.68, .65, .64], 'monstera-planta-ceriman-30349490', '#ece1ce'),
  collectionItem('sansevieria', 'SANSEVIERIA', 'plants', [.29, .4, .26], 'sansevieria-trifasciata-planta-sansevieria-00421029', '#e9e1cf'),
  collectionItem('rodalm', 'RÖDALM', 'art', [.52, .72, .03], 'rodalm-marco-efecto-roble-60566401', '#cbc6b8'),
  collectionItem('fiskbo', 'FISKBO', 'art', [.43, .53, .01], 'fiskbo-marco-negro-50295655', '#d6c5ad'),
  collectionItem('elsystem', 'ELSYSTEM', 'rugs', [1.33, .007, 1.95], 'elsystem-alfombra-pelo-corto-multicolor-30580922', '#c0bab1'),
  collectionItem('lohals', 'LOHALS', 'rugs', [2.3, .014, 2.3], 'lohals-alfombra-natural-10504024', '#b1bbb8'),
  collectionItem('varmblixt', 'VARMBLIXT', 'decor', [.3, .11, .3], 'varmblixt-lampara-mesa-pared-led-naranja-vidrio-redondo-80499199', '#aa9b89'),
  collectionItem('parlhagg', 'PÄRLHÄGG', 'decor', [.1, .14, .1], 'parlhagg-florero-jarron-rosa-claro-30637725', '#aebbb9'),
  collectionItem('konstrunda', 'KONSTRUNDA', 'decor', [.26, .1, .22], 'konstrunda-adorno-negro-10613546', '#d3c8ba'),
]

export function publicAssetFile(revision: PublicAssetRevision, file: 'preview.png' | 'front.png' | 'side.png' | 'model.glb') {
  return `/demo-assets/${revision.id}/${file}`
}
