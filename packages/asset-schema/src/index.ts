import { z } from 'zod'

const finite = (min: number, max: number) => z.number().finite().min(min).max(max)
export const DimensionsSchema = z.tuple([finite(.05, 20), finite(.05, 20), finite(.05, 20)])
const monsteraPage = 'https://www.vertbaudet.fr/tapis-xl-coton-lavable-feuille-monstera-vert.htm'
export const monsteraUrl = monsteraPage + '?ProductId=341003745&FiltreCouleur=1321&FiltreTaille=TU'
export function isMonsteraUrl(value?: string) {
  if (!value?.startsWith(monsteraPage + '?')) return false
  const query = new URL(value).searchParams
  const matches = (name: string, expected: string) => query.getAll(name).length === 1 && query.get(name) === expected
  return matches('ProductId', '341003745') && matches('FiltreCouleur', '1321')
    && (!query.has('FiltreTaille') || matches('FiltreTaille', 'TU'))
}
// A 15 mm woven rug is thinner than the general furniture limit. Keep the
// exception confined to its published envelope and the matching product.
export const MonsteraDimensionsSchema = z.tuple([z.literal(1.2), z.literal(.015), z.literal(1.6)])
const inputDimensions = DimensionsSchema.or(MonsteraDimensionsSchema)
const vector = (min: number, max: number) => z.tuple([finite(min, max), finite(min, max), finite(min, max)])
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
export const ProductUrlSchema = z.string().max(2048).url().refine((value) => {
  let url: URL
  try { url = new URL(value) } catch { return false }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
    && !url.port && host.includes('.') && !host.endsWith('.local') && !host.endsWith('.localhost')
    && !/^\d+\.\d+\.\d+\.\d+$/.test(host) && !host.includes(':')
}, 'Use a public product URL without credentials, an IP address, or a custom port')

export const CreateJobInputSchema = z.strictObject({
  url: ProductUrlSchema.optional(),
  notes: z.string().trim().max(12000).default(''),
  dimensions: inputDimensions.optional(),
  referenceImageIds: z.array(z.uuid()).max(4).optional(),
}).refine(({ url, referenceImageIds }) => !!url || !!referenceImageIds?.length,
  { message: 'Provide a public product URL or at least one reference photo', path: ['url'] })
  .refine(({ dimensions, url }) => !dimensions || dimensions[1] >= .05 || isMonsteraUrl(url),
  { message: 'Only the Monstera Leaf rug accepts this thickness', path: ['dimensions'] })
export type CreateJobInput = z.infer<typeof CreateJobInputSchema>
export const AnswersInputSchema = z.strictObject({
  notes: z.string().trim().min(1).max(12000),
  // The server revalidates the combined answer and original URL as a job.
  dimensions: inputDimensions.optional(),
  referenceImageIds: z.array(z.uuid()).max(4).optional(),
})
export type AnswersInput = z.infer<typeof AnswersInputSchema>
export const RevisionInputSchema = z.strictObject({
  feedback: z.string().trim().min(1).max(12000),
  referenceImageIds: z.array(z.uuid()).max(4).optional(),
})
export type RevisionInput = z.infer<typeof RevisionInputSchema>
export interface ReferenceImage { id: string; name: string; url: string }

export const SourceSchema = z.object({
  url: ProductUrlSchema.optional(),
  description: z.string().trim().min(1).max(12000),
  dimensionalStatus: z.enum(['estimated', 'user-supplied', 'manufacturer-specified']),
  references: z.array(ProductUrlSchema).max(20).optional(),
  notes: z.array(z.string().max(2000)).max(20).optional(),
})
export type Source = z.infer<typeof SourceSchema>
export const PartSchema = z.strictObject({
  name: z.string().min(1).max(100),
  shape: z.enum(['box', 'ellipsoid', 'cylinder', 'cone', 'cushion']),
  dimensions: vector(.005, 20),
  position: vector(-20, 20),
  rotation: vector(-180, 180),
  color,
  roughness: finite(0, 1),
  metallic: finite(0, 1),
  bevel: finite(0, .1),
  upholstery: z.strictObject({
    roundness: finite(.15, 1),
    tuftRows: z.number().int().min(0).max(4),
    tuftColumns: z.number().int().min(0).max(4),
    texture: z.enum(['plain', 'woven', 'corduroy']),
  }).optional(),
})
const base = {
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  label: z.string().trim().min(1).max(200),
  units: z.literal('meters'),
  dimensions: DimensionsSchema,
  material: z.strictObject({ baseColor: color, roughness: finite(0, 1) }),
  source: SourceSchema,
}
export const twinsUrl = 'https://www.maisonsdumonde.com/FR/fr/p/tables-gigognes-en-marbre-et-chene-twins-166089.htm'
export const twinsDimensions = { large: [.50, .45, .50], small: [.40, .40, .40] } as const
export function isTwinsUrl(value?: string) {
  return value?.split(/[?#]/, 1)[0] === twinsUrl
}
export const couchieDimensions = {
  sofa: [2, .72, 1], lounge: [2, .54, 2], single: [2, .36, 1], double: [2, .18, 2],
} as const
export function isCouchieWineUrl(value?: string) {
  if (!value?.startsWith('https://couchies.eu/products/couchie?')) return false
  const variants = new URL(value).searchParams.getAll('variant')
  return variants.length === 1 && variants[0] === '52495204876626'
}
export const cameron140NudeUrl = 'https://www.sweeek.fr/product/lit-coffre-sommier-a-lattes-et-tete-de-lit-nude-1'
export function isBrimnesUrl(value?: string) {
  return value?.split(/[?#]/, 1)[0].replace(/\/$/, '') === 'https://www.ikea.com/fr/fr/p/brimnes-cadre-lit-avec-rangement-blanc-luroey-s19928288'
}
export const oraneUrl = 'https://www.atmosphera.com/fr/p/suspension--orane--92365.html'
export const oraneDrop = { min: .30, max: 1 } as const
export function isOraneUrl(value?: string) {
  return value?.split(/[?#]/, 1)[0] === oraneUrl
}
export function isGaiaUrl(value?: string) {
  return /^https:\/\/www\.amazon\.fr\/(?:IDMarket-Table-Manger-Personnes-Plateau\/)?dp\/B0DSR63V1T(?:\/ref=[^?#]*)?\/?(?:[?#].*)?$/.test(value ?? '')
}
export function isAnnaPineGreenUrl(value?: string) {
  if (!value?.startsWith('https://sostrenegrene.com/fr/produits/mobilier/chaise-en-velours-p-621382e?')) return false
  const variants = new URL(value).searchParams.getAll('variant')
  return variants.length === 1 && variants[0] === '516394-005'
}
const kanaPage = 'https://www.sklum.com/fr/acheter-lot-de-4-chaises/219117-pack-de-4-chaises-de-salle-a-manger-rembourrees-et-en-acier-kana.html'
export function isKanaUrl(value?: string) {
  if (!value?.startsWith(kanaPage + '?')) return false
  const variants = new URL(value).searchParams.getAll('id_c')
  return variants.length === 1 && variants[0] === '616528'
}
export const hmRiceLampUrl = 'https://www2.hm.com/fr_fr/productpage.1277534002.html'
export const laiaUrl = 'https://www.atmosphera.com/fr/p/miroir-corde-organique--laia--87883.html'
export function isLaiaUrl(value?: string) {
  // The storefront also appends its search identifier directly after .html.
  return value === laiaUrl || !!value?.startsWith(laiaUrl) && /^[?&]queryID=[a-fA-F0-9]{32}$/.test(value.slice(laiaUrl.length))
}
export const laiaDimensions = { vertical: [.58, 1.14, .05], horizontal: [1.14, .58, .05] } as const
// Etsy localizes the slug. The listing number distinguishes the white SELJE.
export function isSeljeUrl(value?: string) {
  return /^https:\/\/(?:www\.)?etsy\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?listing\/4512025014(?:\/[a-zA-Z0-9-]+)?\/?(?:[?#].*)?$/.test(value ?? '')
}
export const AssetRequestSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...base, kind: z.literal('rug'), parameters: z.strictObject({ sku: z.literal('C-MONSTERA') }),
    dimensions: MonsteraDimensionsSchema,
    source: SourceSchema.extend({ url: ProductUrlSchema.refine(isMonsteraUrl) }),
  }),
  z.strictObject({
    ...base, kind: z.literal('nightstand'), parameters: z.strictObject({ model: z.literal('selje-white') }),
    dimensions: z.tuple([z.literal(.46), z.literal(.555), z.literal(.37)]),
    source: SourceSchema.extend({ url: ProductUrlSchema.refine(isSeljeUrl) }),
  }),
  z.strictObject({
    ...base, kind: z.literal('floor-lamp'), parameters: z.strictObject({ sku: z.literal('1277534002') }),
    dimensions: z.tuple([z.literal(.369), z.literal(1.214), z.literal(.369)]),
    source: SourceSchema.extend({ url: z.literal(hmRiceLampUrl) }),
  }),
  z.strictObject({ ...base, kind: z.literal('table'), parameters: z.strictObject({
    topThickness: finite(.005, 10), legWidth: finite(.005, 5), legInset: finite(0, 10),
  }) }),
  z.strictObject({ ...base, kind: z.literal('wingback-chair'), parameters: z.strictObject({ seatDimensions: vector(.1, 20) }) }),
  // Each half of the set has its own floor pivot and support surface.
  z.strictObject({
    ...base, kind: z.literal('nesting-table'),
    parameters: z.strictObject({ sku: z.literal('166089'), size: z.enum(['large', 'small']) }),
    source: SourceSchema.extend({ url: ProductUrlSchema.refine(isTwinsUrl) }),
  }),
  // Only the cord length changes with the chosen ceiling-to-globe drop.
  z.strictObject({
    ...base, kind: z.literal('pendant-light'), parameters: z.strictObject({ sku: z.literal('202688') }),
    dimensions: z.tuple([z.literal(.78), finite(oraneDrop.min, oraneDrop.max), z.literal(.78)]),
    source: SourceSchema.extend({ url: ProductUrlSchema.refine(isOraneUrl) }),
  }),
  z.strictObject({
    ...base, kind: z.literal('dining-chair'),
    parameters: z.strictObject({ sku: z.enum(['516394-005', '219117-616528']) }),
    source: SourceSchema.extend({ url: ProductUrlSchema }),
  }).superRefine(({ parameters, source, dimensions }, ctx) => {
    const kana = parameters.sku === '219117-616528'
    if (!(kana ? isKanaUrl(source.url) : isAnnaPineGreenUrl(source.url))) {
      ctx.addIssue({ code: 'custom', message: 'Chair reference must match its SKU', path: ['source', 'url'] })
    }
    // The ANNA title gives the usable seat depth. Placement needs the full shell.
    const chair = kana ? [.49, .79, .51] : [.54, .81, .565]
    if (chair.some((length, i) => length !== dimensions[i])) {
      ctx.addIssue({ code: 'custom', message: 'Dimensions must match one chair', path: ['dimensions'] })
    }
  }),
  z.strictObject({
    ...base, kind: z.literal('dining-table'), parameters: z.strictObject({ sku: z.literal('16481') }),
    dimensions: z.tuple([z.literal(1.1), z.literal(.75), z.literal(1)]),
    source: SourceSchema.extend({ url: ProductUrlSchema.refine(isGaiaUrl) }),
  }),
  z.strictObject({
    ...base, kind: z.literal('modular-sofa'),
    parameters: z.strictObject({ variant: z.literal('52495204876626'), mode: z.enum(['sofa', 'lounge', 'single', 'double']) }),
    source: SourceSchema.extend({ url: ProductUrlSchema.refine(isCouchieWineUrl) }),
  }),
  // The two mechanisms have different footprints, bedding and travel.
  z.strictObject({
    ...base, kind: z.literal('storage-bed'),
    parameters: z.strictObject({ sku: z.enum(['IBEDCAM140BCND', '199.282.88']) }),
    source: SourceSchema.extend({ url: ProductUrlSchema }),
  }).superRefine(({ parameters, source, dimensions }, ctx) => {
    const drawers = parameters.sku === '199.282.88'
    if (drawers ? !isBrimnesUrl(source.url) : source.url !== cameron140NudeUrl) {
      ctx.addIssue({ code: 'custom', message: 'Bed reference must match its SKU', path: ['source', 'url'] })
    }
    const frame = drawers ? [1.86, .47, 2.06] : [1.535, 1.02, 2.06]
    if (frame.some((length, i) => length !== dimensions[i])) {
      ctx.addIssue({ code: 'custom', message: 'Dimensions must match the bed frame', path: ['dimensions'] })
    }
  }),
  z.strictObject({
    ...base, kind: z.literal('wall-mirror'),
    parameters: z.strictObject({ model: z.literal('laia'), orientation: z.enum(['vertical', 'horizontal']) }),
    source: SourceSchema.extend({ url: ProductUrlSchema.refine(isLaiaUrl) }),
  }),
  z.strictObject({ ...base, kind: z.literal('procedural'), parameters: z.strictObject({ parts: z.array(PartSchema).min(1).max(128) }) }),
]).superRefine((request, ctx) => {
  const [width, height, depth] = request.dimensions
  if (request.kind === 'table') {
    const { topThickness, legWidth, legInset } = request.parameters
    if (topThickness > height / 2 || legWidth > Math.min(width, depth) / 4 || 2 * (legInset + legWidth) >= Math.min(width, depth)) {
      ctx.addIssue({ code: 'custom', message: 'Table parameters must fit its outer dimensions', path: ['parameters'] })
    }
  } else if (request.kind === 'nesting-table' && twinsDimensions[request.parameters.size].some((value, i) => value !== request.dimensions[i])) {
    ctx.addIssue({ code: 'custom', message: 'Dimensions must match the selected Twins table', path: ['dimensions'] })
  } else if (request.kind === 'modular-sofa' && couchieDimensions[request.parameters.mode].some((value, i) => value !== request.dimensions[i])) {
    ctx.addIssue({ code: 'custom', message: 'Dimensions must match the Couchie configuration', path: ['dimensions'] })
  } else if (request.kind === 'wall-mirror' && laiaDimensions[request.parameters.orientation].some((value, i) => value !== request.dimensions[i])) {
    ctx.addIssue({ code: 'custom', message: 'Dimensions must match the Laia mounting orientation', path: ['dimensions'] })
  } else if (request.kind === 'wingback-chair' && request.parameters.seatDimensions.some((value, i) => value > request.dimensions[i])) {
    ctx.addIssue({ code: 'custom', message: 'Seat dimensions must fit the chair', path: ['parameters'] })
  }
})
export type AssetRequest = z.infer<typeof AssetRequestSchema>
export const AssetPlanSchema = z.strictObject({
  status: z.enum(['ready', 'needs_input']),
  label: z.string().max(200),
  summary: z.string().max(12000),
  questions: z.array(z.string().min(1).max(2000)).max(8),
  warnings: z.array(z.string().max(2000)).max(20),
  recipe: AssetRequestSchema.nullable(),
}).superRefine((plan, ctx) => {
  if (plan.status === 'ready' && !plan.recipe) ctx.addIssue({ code: 'custom', message: 'A ready plan requires a recipe' })
  if (plan.status === 'needs_input' && (!plan.questions.length || plan.recipe)) ctx.addIssue({ code: 'custom', message: 'An incomplete plan requires questions and no recipe' })
})
export type AssetPlan = z.infer<typeof AssetPlanSchema>
export const VisualReviewSchema = z.strictObject({
  verdict: z.enum(['accept', 'revise', 'needs_input']),
  summary: z.string().min(1).max(6000),
  issues: z.array(z.string().min(1).max(2000)).max(12),
  recipe: AssetRequestSchema.nullable(),
  questions: z.array(z.string().min(1).max(2000)).max(3),
}).superRefine((review, ctx) => {
  if (review.verdict === 'revise' && !review.recipe) ctx.addIssue({ code: 'custom', message: 'A revision requires a recipe' })
  if (review.verdict !== 'revise' && review.recipe) ctx.addIssue({ code: 'custom', message: 'Only revisions carry recipes' })
  if (review.verdict === 'needs_input' && !review.questions.length) ctx.addIssue({ code: 'custom', message: 'Missing evidence requires a question' })
})
export type VisualReview = z.infer<typeof VisualReviewSchema>

export const jobStatuses = ['queued', 'analyzing', 'needs_input', 'generating', 'completed', 'failed', 'cancelled'] as const
export type JobStatus = typeof jobStatuses[number]
export const jobEventKinds = ['queued', 'analysis', 'search', 'source', 'reference', 'plan', 'question', 'answer', 'modeling', 'render', 'validation', 'review', 'revision', 'complete', 'error', 'cancelled', 'retry'] as const
export type JobEventKind = typeof jobEventKinds[number]
/** Observable tool actions and milestones; never a model's internal reasoning. */
export interface JobEventInput {
  kind: JobEventKind
  message: string
  detail?: string
  url?: string
}
export interface JobEvent extends JobEventInput {
  seq: number
  jobId: string
  attempt: number
  at: string
}
export interface Job {
  id: string
  status: JobStatus
  input: CreateJobInput
  createdAt: string
  updatedAt: string
  stage: string
  questions: string[]
  error: string | null
  assetId: string | null
  warnings: string[]
  parentAssetId?: string
  feedback?: string
}
export interface Asset {
  id: string
  jobId: string
  label: string
  kind: AssetRequest['kind']
  dimensions: [number, number, number]
  createdAt: string
  source: Source
  fidelityStatus: 'draft'
  files: { model: string; preview: string; front?: string; side?: string; blend: string; manifest: string; request: string }
  warnings: string[]
  parentAssetId?: string
  revision?: number
  referenceImages?: ReferenceImage[]
  visualReview?: { verdict: VisualReview['verdict']; summary: string; issues: string[]; iterations: number }
  /** Private presentation. Only the chosen orientation is copied on placement. */
  library?: LibraryMetadata
}

export const couchieModes = ['sofa', 'lounge', 'double', 'single'] as const
export const laiaModes = ['vertical', 'horizontal'] as const
export type CouchieMode = typeof couchieModes[number]
export type AssetMode = CouchieMode | typeof laiaModes[number]

// Blender exports measured bounds as floats. Allow 0.1 mm of rounding here,
// while keeping generation requests subject to their exact dimension checks.
function matchesEnvelope(size: readonly number[], reference: readonly number[]) {
  return reference.every((n, i) => Math.abs(n - size[i]) <= .0001)
}

export function couchieMode(size: readonly number[]) {
  return couchieModes.find(mode => matchesEnvelope(size, couchieDimensions[mode]))
}

export function laiaOrientation(size: readonly number[]) {
  return laiaModes.find(mode => matchesEnvelope(size, laiaDimensions[mode]))
}

/** Two sizes from the same product page (such as Twins) can be distinct
 * objects. Only known configurations of the same product share metadata. */
export function assetConfiguration(asset: Pick<Asset, 'kind' | 'source' | 'dimensions'>) {
  if (asset.kind === 'wall-mirror' && isLaiaUrl(asset.source.url)) {
    const mode = laiaOrientation(asset.dimensions)
    if (mode) return { product: 'laia', mode, name: 'Laia · Atmosphera' } as const
  }
  if (asset.kind === 'modular-sofa' && isCouchieWineUrl(asset.source.url)) {
    const mode = couchieMode(asset.dimensions)
    if (mode) return { product: 'couchie-wine', mode, name: 'Couchie Wine' } as const
  }
}

export function libraryKey(asset: Asset) {
  const configuration = assetConfiguration(asset)
  return configuration ? `product:${configuration.product}` : `asset:${asset.id}`
}

export function libraryName(asset: Asset) {
  return asset.library?.name ?? assetConfiguration(asset)?.name ?? asset.label
}

export const LibraryEditSchema = z.strictObject({
  version: z.number().int().nonnegative(),
  name: z.string().trim().min(1).max(200).regex(/^[^\r\n]+$/).optional(),
  description: z.string().trim().max(12000).optional(),
  comments: z.string().trim().max(4000).optional(),
  // X, Y, Z angles in radians. A pose never changes the authored model.
  orientation: vector(-2 * Math.PI, 2 * Math.PI).optional(),
  // Only the addressed model may be chosen. Never accept another user's id.
  prefer: z.literal(true).optional(),
}).refine(input => input.name !== undefined || input.description !== undefined || input.comments !== undefined || input.orientation !== undefined || input.prefer)
export type LibraryEdit = z.infer<typeof LibraryEditSchema>
export type LibraryMetadata = Omit<LibraryEdit, 'prefer'> & { preferredMode?: AssetMode }

export type WorkshopIssue = 'authentication' | 'expired' | 'model' | 'billing' | 'rate_limit' | 'connection'

export interface Health {
  status: 'ok'
  foundationAgentEnabled?: boolean
  projectGenerationEnabled?: boolean
  generationEnabled?: boolean
  codex: {
    available: boolean; authenticated: boolean; authMode: 'chatgpt' | 'api-key' | 'unavailable'
    model?: string; reasoning?: 'persistent' | 'max'; issue?: WorkshopIssue
  }
  blender: { available: boolean }
  activeJobId: string | null
}
