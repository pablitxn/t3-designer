import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createProjectFoundations, projectFoundationReadiness, ProjectFoundationsSchema, ProjectSnapshotSchema, FoundationModelsSchema, FoundationVersionSchema, foundationInputFingerprintValue, type FoundationModels, type FoundationVersion, type ProjectFoundations, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { z } from 'zod'
import { HomePlanSchema, type HomePlan } from '@t3-designer/scene-schema'
import { assembleFoundationScenes, rebaseBuildingFoundation } from '@t3-designer/scene-model/foundation-scenes'
import type { Transaction } from 'kysely'
import { recordSecurity, reportSecurity, type SecurityEvent } from './security-events.ts'
import type { AppDatabase, AppTables } from './app-database.ts'
import { AccountError, accountBody, accountJson, parseInput, type Accounts, type User } from './accounts.ts'

export type ProjectRole = 'owner' | 'editor' | 'viewer'
export interface ProjectSummary {
  id: string; name: string; notes: string; ownerId: string; role: ProjectRole
  revision: number; createdAt: string; updatedAt: string
  stage: 'setup' | 'ready'
  canDuplicate: boolean; canViewBudget: boolean
}
export interface ProjectDocument extends ProjectSummary { scene: ProjectSnapshot | null; foundations: ProjectFoundations | null; foundationModels?: FoundationModels | null; planning?: HomePlan }
export type ProjectAssetReference = { id: string; url: string; repoPath: string }
type ProjectUpdate = {
  revision: number; name?: string; notes?: string; scene?: unknown; foundations?: unknown
  levels?: unknown; activeLevelId?: string; planning?: unknown
}

// Content changes advance the revision. Membership and individual grants can
// change independently, so a revision alone cannot validate a private view.
type ProjectVersion = Pick<ProjectSummary, 'id' | 'revision' | 'updatedAt' | 'role' | 'canDuplicate' | 'canViewBudget'>
function projectTag(user: User, view: ProjectVersion) {
  const identity = [user.id, view.id, view.revision, view.updatedAt, view.role, view.canDuplicate, view.canViewBudget]
  return 'W/"project-v1-' + createHash('sha256').update(JSON.stringify(identity)).digest('base64url') + '"'
}

const nameSchema = z.string().trim().min(1).max(120)
const notesSchema = z.string().max(20_000)
const revisionSchema = z.number().int().positive()
const assetReferenceSchema = z.object({ id: z.string().min(1).max(128), url: z.string(), repoPath: z.string() })
const idPattern = /^[a-f0-9-]{36}$/

function decodePlanning(value: string | null) {
  return value === null ? undefined : HomePlanSchema.parse(JSON.parse(value))
}

// Restoring a design leaves the live shopping plan intact. Avoid retaining
// a second, obsolete copy of supplier and spending details in checkpoints.
function checkpointDocument(project: ProjectDocument) {
  return JSON.stringify({ ...project, planning: undefined })
}

// A rebuilt floor can retire a model. Keep the existing cost editable.
// Only a new or changed link needs to be checked against the floor catalog.
function newModelLinks(plan: HomePlan, previous: HomePlan | undefined) {
  const saved = new Map(previous?.items.map(item => [item.id, item.model]))
  return plan.items.flatMap(({ id, model }) => {
    if (!model) return []
    const original = saved.get(id)
    return original?.assetId === model.assetId && original.levelId === model.levelId ? [] : [model]
  })
}

function validatePlanning(value: unknown, previous: HomePlan | undefined, scene: ProjectSnapshot | null, models: FoundationModels | null) {
  const plan = parseInput(HomePlanSchema, value)
  const catalogs = new Map<string | null, Set<string>>()
  if (models?.levels.length) {
    for (const level of models.levels) catalogs.set(level.id, new Set(level.scene.assets.map(asset => asset.id)))
  } else if (scene) catalogs.set(null, new Set(scene.assets.map(asset => asset.id)))
  for (const model of newModelLinks(plan, previous)) {
    if (!catalogs.get(model.levelId)?.has(model.assetId)) {
      throw new AccountError(400, 'El modelo no pertenece al catálogo de la planta.')
    }
  }
  return plan
}

export async function createProjects(options: {
  database: AppDatabase; accounts: Accounts; bundledScenePath?: string
  validateAssetReference?: (user: User, projectId: string, asset: ProjectAssetReference) => Promise<boolean>
  cloneAssetReferences?: (sourceId: string, targetId: string, user: User, scene: ProjectSnapshot, replacements: Map<string, string>) => Promise<ProjectSnapshot>
  validatePlanReference?: (user: User, projectId: string, referenceId: string) => Promise<boolean>
  clonePlanReferences?: (sourceId: string, targetId: string, user: User, foundations: ProjectFoundations) => Promise<void>
  purgeProjectData?: (projectId: string) => Promise<boolean>
}) {
  const { database, accounts } = options
  const db = database.db
  // Only an explicit template request reads the example during creation.
  // Ordinary projects still start empty, even on installations without assets.
  const scenePath = options.bundledScenePath ?? fileURLToPath(new URL('../../../assets/scenes/t3-project.json', import.meta.url))
  const referenceScene = async () => ProjectSnapshotSchema.parse(JSON.parse(await readFile(scenePath, 'utf8')))
  let publicAssets: Map<string, ProjectSnapshot['assets'][number]> | undefined
  // A URL pattern alone cannot prove that the revision was actually shipped.
  let furniture: Set<string> | undefined
  async function catalogAsset(asset: ProjectAssetReference) {
    if (asset.url !== `/demo-assets/${asset.id}/model.glb` || asset.repoPath !== `apps/web/public${asset.url}`) return false
    if (!furniture) {
      // The standalone API image includes only the catalog, without a web workspace.
      const packaged = new URL('../../../assets/demo-assets/catalog.json', import.meta.url)
      const path = existsSync(packaged) ? packaged : new URL('../../web/public/demo-assets/catalog.json', import.meta.url)
      const catalog = z.object({ assets: z.array(z.object({ id: z.string().regex(/^[\w-]+-v\d+$/) })) }).parse(JSON.parse(await readFile(path, 'utf8')))
      furniture = new Set(catalog.assets.map(item => item.id))
    }
    return furniture.has(asset.id)
  }
  const decodeFoundations = (value: string | null): ProjectFoundations | null => value === null ? null : ProjectFoundationsSchema.parse(JSON.parse(value))
  const permissions = (role: ProjectRole, grants?: { canDuplicate: boolean | number | null; canViewBudget: boolean | number | null }) => ({
    canDuplicate: role === 'owner' || Boolean(grants?.canDuplicate), canViewBudget: role === 'owner' || Boolean(grants?.canViewBudget),
  })
  const summary = (row: Pick<AppTables['t3_project'], 'id' | 'ownerId' | 'name' | 'notes' | 'revision' | 'createdAt' | 'updatedAt'>, role: ProjectRole, foundations: ProjectFoundations | null, sceneAvailable: boolean, grants?: { canDuplicate: boolean | number | null; canViewBudget: boolean | number | null }): ProjectSummary => ({
    ...permissions(role, grants),
    id: row.id, ownerId: row.ownerId, name: row.name, notes: row.notes, revision: row.revision, createdAt: row.createdAt, updatedAt: row.updatedAt, role,
    stage: projectFoundationReadiness(foundations, sceneAvailable).ready ? 'ready' : 'setup',
  })
  function readable(user: User, connection = db) {
    return connection.selectFrom('t3_project as p').leftJoin('t3_project_member as m', join => join
      .onRef('m.projectId', '=', 'p.id').on('m.userId', '=', user.id))
      .where('p.archivedAt', 'is', null)
      .where(eb => eb.or([eb('p.ownerId', '=', user.id), eb('m.role', 'in', ['editor', 'viewer'])]))
      .select(['p.ownerId', 'm.role', 'm.canDuplicate', 'm.canViewBudget'])
  }
  function roleOf(user: User, row: { ownerId: string; role: string | null }): ProjectRole {
    return row.ownerId === user.id ? 'owner' : row.role === 'editor' ? 'editor' : 'viewer'
  }
  async function access(user: User, projectId: string): Promise<ProjectRole | null> {
    const row = await readable(user).where('p.id', '=', projectId).executeTakeFirst()
    return row ? roleOf(user, row) : null
  }
  // Serialize membership updates with archive, deletion and the final copy authorization.
  async function lockActiveProject(tx: Transaction<AppTables>, id: string) {
    let query = tx.selectFrom('t3_project').select(['ownerId', 'revision']).where('id', '=', id).where('archivedAt', 'is', null)
    if (database.dialect === 'postgres') query = query.forUpdate()
    const row = await query.executeTakeFirst()
    if (!row) throw new AccountError(404, 'Proyecto no encontrado.')
    return row
  }
  async function requireAccess(user: User, projectId: string, mode: 'read' | 'write' | 'owner' = 'read'): Promise<ProjectRole> {
    const role = await access(user, projectId)
    // Do not reveal whether another person's private project exists.
    if (!role) throw new AccountError(404, 'Proyecto no encontrado.')
    if ((mode === 'write' && role === 'viewer') || (mode === 'owner' && role !== 'owner')) throw new AccountError(403, 'No tenés permiso para modificar este proyecto.')
    return role
  }
  async function validateScene(user: User, projectId: string, value: unknown): Promise<ProjectSnapshot> {
    if (!value || typeof value !== 'object' || !('assets' in value) || !Array.isArray(value.assets)) throw new AccountError(400, 'Escena inválida.')
    for (const raw of value.assets) {
      const asset = parseInput(assetReferenceSchema, raw)
      if (!publicAssets) {
        const scene = await referenceScene()
        publicAssets = new Map(scene.assets.map(asset => [asset.id, asset]))
      }
      const bundled = publicAssets.get(asset.id)
      if (bundled && bundled.url === asset.url && bundled.repoPath === asset.repoPath) continue
      if (await catalogAsset(asset)) continue
      if (!idPattern.test(asset.id) || asset.url !== `/api/projects/${projectId}/assets/${asset.id}/files/model.glb` || !options.validateAssetReference
        || !await options.validateAssetReference(user, projectId, asset)) throw new AccountError(400, 'La escena contiene un recurso no autorizado.')
    }
    const parsed = ProjectSnapshotSchema.safeParse(value)
    if (!parsed.success) throw new AccountError(400, 'La escena no cumple el formato de proyecto.')
    if (parsed.data.project.id !== projectId) throw new AccountError(400, 'La escena pertenece a otro proyecto.')
    return parsed.data
  }
  async function validateFoundations(user: User, projectId: string, value: unknown): Promise<ProjectFoundations> {
    const foundations = parseInput(ProjectFoundationsSchema, value)
    if (foundations.dwelling.status !== 'draft' || foundations.building.status !== 'draft') {
      throw new AccountError(400, 'Las bases requieren modelos revisados antes de completarse.')
    }
    await validateFoundationPlanReferences(user, projectId, foundations)
    return foundations
  }
  async function validateFoundationPlanReferences(user: User, projectId: string, foundations: ProjectFoundations): Promise<void> {
    const referenceIds = new Set(foundations.dwelling.levels.flatMap(level => level.planReferences.map(reference => reference.id)))
    for (const referenceId of referenceIds) {
      if (!options.validatePlanReference || !await options.validatePlanReference(user, projectId, referenceId)) {
        throw new AccountError(400, 'Uno de los planos no pertenece a este proyecto o ya no está disponible.')
      }
    }
  }
  const decodeModels = (value: string | null): FoundationModels | null => value === null ? null : FoundationModelsSchema.parse(JSON.parse(value))
  async function activeProject(projectId: string) {
    const row = await db.selectFrom('t3_project').selectAll().where('id', '=', projectId).where('archivedAt', 'is', null).executeTakeFirst()
    if (!row) throw new AccountError(404, 'Proyecto no encontrado.')
    return row
  }
  async function get(user: User, projectId: string, connection = db): Promise<ProjectDocument> {
    // Read content and grants in the same statement so revocation cannot race a second lookup.
    const row = await readable(user, connection).selectAll('p').where('p.id', '=', projectId).executeTakeFirst()
    if (!row) throw new AccountError(404, 'Proyecto no encontrado.')
    const scene = JSON.parse(row.scene) as ProjectSnapshot | null, foundations = decodeFoundations(row.foundations)
    const details = summary(row, roleOf(user, row), foundations, scene !== null, row)
    return { ...details, scene, foundations, foundationModels: decodeModels(row.foundationModels),
      ...(details.canViewBudget ? { planning: decodePlanning(row.planning) } : {}) }
  }
  async function readProject(user: User, id: string, validator: string | undefined, response: ServerResponse) {
    if (validator) {
      // Check live access even on a hit. Unchanged views need no scene, model or budget columns.
      const row = await readable(user).select(['p.id', 'p.revision', 'p.updatedAt']).where('p.id', '=', id).executeTakeFirst()
      if (!row) throw new AccountError(404, 'Proyecto no encontrado.')
      const role = roleOf(user, row)
      const tag = projectTag(user, { ...row, role, ...permissions(role, row) })
      if (validator === '*' || validator.split(',').some(value => value.trim().replace(/^W\//, '') === tag.slice(2))) {
        response.writeHead(304, { ETag: tag, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
        response.end()
        return
      }
    }
    // On a miss, derive both the body and its validator from a fresh authorized read.
    const project = await get(user, id)
    response.setHeader('ETag', projectTag(user, project))
    accountJson(response, 200, { project })
  }
  function summaries(user: User, connection = db) {
    return readable(user, connection).select(['p.id', 'p.name', 'p.notes', 'p.revision', 'p.createdAt', 'p.updatedAt', 'p.foundations'])
      .select(eb => eb('p.scene', '!=', 'null').as('hasScene'))
  }
  async function list(user: User): Promise<ProjectSummary[]> {
    const rows = await summaries(user).orderBy('p.updatedAt', 'desc').execute()
    return rows.map(row => summary(row, roleOf(user, row), decodeFoundations(row.foundations), Boolean(row.hasScene), row))
  }
  async function savedSummary(user: User, id: string, tx: Transaction<AppTables>) {
    const row = await summaries(user, tx).select('p.planning').where('p.id', '=', id).executeTakeFirst()
    if (!row) throw new AccountError(404, 'Proyecto no encontrado.')
    const details = summary(row, roleOf(user, row), decodeFoundations(row.foundations), Boolean(row.hasScene), row)
    return { ...details, ...(details.canViewBudget ? { planning: decodePlanning(row.planning) } : {}) }
  }
  async function listArchived(user: User) {
    return db.selectFrom('t3_project').select(['id', 'name', 'revision', 'archivedAt'])
      .where('ownerId', '=', user.id).where('archivedAt', 'is not', null).orderBy('archivedAt', 'desc').execute()
  }
  async function ownedProject(user: User, id: string, revision: number) {
    const row = await db.selectFrom('t3_project').select(['name', 'revision'])
      .where('id', '=', id).where('ownerId', '=', user.id).executeTakeFirst()
    if (!row) {
      if (await access(user, id)) throw new AccountError(403, 'Solo el propietario puede administrar este proyecto.')
      throw new AccountError(404, 'Proyecto no encontrado.')
    }
    if (row.revision !== revision) throw new AccountError(409, 'El proyecto cambió. Actualizá la lista.')
    return row
  }
  async function changeArchive(user: User, id: string, revision: number, archive: boolean) {
    await ownedProject(user, id, revision)
    const now = new Date().toISOString()
    // Both transitions invalidate drafts that predate the change of access.
    await db.transaction().execute(async tx => {
      const updated = await tx.updateTable('t3_project').set({ archivedAt: archive ? now : null, updatedAt: now, revision: revision + 1 })
        .where('id', '=', id).where('ownerId', '=', user.id).where('revision', '=', revision)
        .where('archivedAt', archive ? 'is' : 'is not', null).returning('id').executeTakeFirst()
      if (!updated) throw new AccountError(409, 'El proyecto cambió. Actualizá la lista.')
      await recordSecurity(tx, { action: archive ? 'project.archive' : 'project.restore', actorId: user.id, projectId: id })
    })
  }
  async function finishProjectCleanup(projectId: string) {
    try {
      if (await options.purgeProjectData?.(projectId)) {
        await db.deleteFrom('t3_project_cleanup').where('projectId', '=', projectId).execute()
      }
    } catch {
      // One unavailable local record must not block other projects or turn
      // a committed deletion into a failed request.
      console.error('Project cleanup deferred until reconciliation')
    }
  }
  async function flushProjectCleanup() {
    if (!options.purgeProjectData) return
    const pending = await db.selectFrom('t3_project_cleanup').select('projectId').execute()
    for (const { projectId } of pending) await finishProjectCleanup(projectId)
  }
  async function deleteProject(user: User, id: string, revision: number, confirmName: string) {
    const project = await ownedProject(user, id, revision)
    if (confirmName !== project.name) throw new AccountError(400, 'El nombre del proyecto no coincide.')
    await db.transaction().execute(async tx => {
      // Memberships and checkpoints cascade in the same commit. Check the
      // name and revision again on the write to protect concurrent edits.
      const deleted = await tx.deleteFrom('t3_project').where('id', '=', id).where('ownerId', '=', user.id)
        .where('revision', '=', revision).where('name', '=', confirmName).returning('id').executeTakeFirst()
      if (!deleted) throw new AccountError(409, 'El proyecto cambió. Actualizá la lista.')
      await recordSecurity(tx, { action: 'project.delete', actorId: user.id, projectId: id })
      if (options.purgeProjectData) await tx.insertInto('t3_project_cleanup').values({ projectId: id }).execute()
    })
    await finishProjectCleanup(id)
  }
  async function create(user: User, input: { name: string; notes?: string; template?: 't3' }, sourceId?: string): Promise<ProjectDocument> {
    if ((await db.selectFrom('t3_project').select('id').where('ownerId', '=', user.id).execute()).length >= 100) throw new AccountError(429, 'Llegaste al límite de 100 proyectos.')
    const id = randomUUID()
    let staged = false
    try { return await materialize(user, input, id, sourceId, () => { staged = true }) }
    catch (error) {
      // Attachments are held by the local library outside the project transaction.
      if (staged && options.purgeProjectData && !await db.selectFrom('t3_project').select('id').where('id', '=', id).executeTakeFirst()) {
        await db.insertInto('t3_project_cleanup').values({ projectId: id }).onConflict(oc => oc.doNothing()).execute()
        await finishProjectCleanup(id)
      }
      throw error
    }
  }
  async function materialize(user: User, input: { name: string; notes?: string; template?: 't3' }, id: string, sourceId: string | undefined, staging: () => void): Promise<ProjectDocument> {
    const now = new Date().toISOString()
    let sourceRevision: number | undefined
    let scene: ProjectSnapshot | null = null
    let foundations: ProjectFoundations | null = createProjectFoundations()
    let foundationModels: FoundationModels | null = null
    let planning: HomePlan | undefined
    async function copyAssets(source: string, original: ProjectSnapshot, levelId: string | null) {
      if (!original.assets.some(asset => asset.url.startsWith('/api/'))) return original
      if (!options.cloneAssetReferences) throw new AccountError(409, 'No se pueden duplicar todavía los recursos privados de este proyecto.')
      const replacements = new Map<string, string>()
      staging()
      const copy = await options.cloneAssetReferences(source, id, user, original, replacements)
      for (const item of planning?.items ?? []) {
        if (item.model?.levelId === levelId) item.model.assetId = replacements.get(item.model.assetId) ?? item.model.assetId
      }
      return copy
    }
    let notes = input.notes ?? ''
    if (input.template === 't3' && !sourceId) {
      scene = await referenceScene()
      scene.apartment.id = 't3-template'
      foundations = null
    } else if (sourceId) {
      const source = await get(user, sourceId)
      if (!source.canDuplicate) throw new AccountError(403, 'No tenés permiso para duplicar este proyecto.')
      sourceRevision = source.revision
      scene = source.scene
      foundations = source.foundations
      foundationModels = source.foundationModels ?? null
      planning = source.planning
      notes = source.notes
      if (scene) scene = await copyAssets(sourceId, scene, null)
      if (foundations?.dwelling.levels.some(level => level.planReferences.length > 0)) {
        if (!options.clonePlanReferences) throw new AccountError(409, 'No se pueden duplicar todavía los planos privados de este proyecto.')
        staging()
        await options.clonePlanReferences(sourceId, id, user, foundations)
      }
    }
    if (scene) {
      scene.project = { id, name: input.name }
      scene = await validateScene(user, id, scene)
    }
    if (foundationModels) {
      for (const level of foundationModels.levels) {
        level.scene = await copyAssets(sourceId!, level.scene, level.id)
        level.scene.project = { id, name: input.name }
        level.scene = await validateScene(user, id, level.scene)
      }
      if (foundationModels.activeLevelId) scene = foundationModels.levels.find(level => level.id === foundationModels!.activeLevelId)?.scene ?? scene
    }
    if (foundations && !foundationModels) foundations = await validateFoundations(user, id, foundations)
    const row = { id, ownerId: user.id, name: input.name, notes, revision: 1, scene: JSON.stringify(scene), foundations: foundations ? JSON.stringify(foundations) : null, foundationModels: foundationModels ? JSON.stringify(foundationModels) : null, createdAt: now, updatedAt: now }
    await db.transaction().execute(async tx => {
      if (sourceId) {
        const original = await lockActiveProject(tx, sourceId)
        if (original.ownerId !== user.id) {
          const member = await tx.selectFrom('t3_project_member').selectAll().where('projectId', '=', sourceId).where('userId', '=', user.id).executeTakeFirst()
          if (!member?.canDuplicate || !['viewer', 'editor'].includes(member.role) || (planning && !member.canViewBudget)) throw new AccountError(403, 'El permiso de copia cambió.')
        }
        if (sourceRevision !== original.revision) throw new AccountError(409, 'El proyecto cambió. Actualizá la lista.')
        await recordSecurity(tx, { action: 'project.clone', actorId: user.id, projectId: sourceId, targetId: id })
      }
      await tx.insertInto('t3_project').values({ ...row, planning: planning ? JSON.stringify(planning) : null }).execute()
    })
    return { ...summary(row, 'owner', foundations, scene !== null), scene, foundations, foundationModels, planning }
  }
  async function createGenerated(user: User, scene: ProjectSnapshot): Promise<ProjectDocument> {
    const id = scene.project.id
    if (!idPattern.test(id)) throw new AccountError(400, 'Identidad de proyecto inválida.')
    const validated = await validateScene(user, id, scene)
    const now = new Date().toISOString()
    await db.transaction().execute(async tx => {
      const owner = await tx.updateTable('user').set(eb => ({ name: eb.ref('name') })).where('id', '=', user.id).returning('suspended').executeTakeFirst()
      if (!owner || owner.suspended) throw new AccountError(403, 'La cuenta no está disponible.')
      const existing = await tx.selectFrom('t3_project').select('ownerId').where('id', '=', id).executeTakeFirst()
      if (existing) { if (existing.ownerId !== user.id) throw new AccountError(409, 'Identidad de proyecto ocupada.'); return }
      if ((await tx.selectFrom('t3_project').select('id').where('ownerId', '=', user.id).execute()).length >= 100) throw new AccountError(429, 'Llegaste al límite de 100 proyectos.')
      await tx.insertInto('t3_project').values({ id, ownerId: user.id, name: validated.project.name, notes: 'Concepto generado con IA. Medidas, distribución y entorno requieren revisión; no es un relevamiento ni documentación de obra.', scene: JSON.stringify(validated), revision: 1, createdAt: now, updatedAt: now }).execute()
    })
    return get(user, id)
  }
  // Unchanged names and model links need no design columns. Returning null
  // delegates renames, new links and floor edits to full design validation.
  async function metadataUpdate(user: User, projectId: string, input: ProjectUpdate) {
    if (input.scene !== undefined || input.foundations !== undefined || input.levels !== undefined || input.activeLevelId !== undefined) return null
    const current = await readable(user).select(['p.name', 'p.notes', 'p.revision'])
      .$if(input.planning !== undefined, query => query.select('p.planning'))
      .where('p.id', '=', projectId).executeTakeFirst()
    if (!current) throw new AccountError(404, 'Proyecto no encontrado.')
    if (current.revision !== input.revision) throw new AccountError(409, 'El proyecto cambió. Recargalo antes de guardar.')
    if (input.name !== undefined && input.name !== current.name) return null
    const planning = input.planning === undefined ? undefined : parseInput(HomePlanSchema, input.planning)
    if (planning && newModelLinks(planning, decodePlanning(current.planning ?? null)).length) return null
    return { name: current.name, notes: input.notes ?? current.notes, planning, design: null }
  }
  async function prepareUpdate(user: User, projectId: string, input: ProjectUpdate) {
    await requireAccess(user, projectId, 'write')
    if (input.planning !== undefined) {
      const current = await readable(user).where('p.id', '=', projectId).executeTakeFirst()
      if (!current || (current.ownerId !== user.id && !current.canViewBudget)) throw new AccountError(403, 'No tenés acceso al presupuesto.')
    }
    const metadata = await metadataUpdate(user, projectId, input)
    if (metadata) return metadata
    const previous = await activeProject(projectId)
    if (previous.revision !== input.revision) throw new AccountError(409, 'El proyecto cambió. Recargalo antes de guardar.')
    const previousFoundations = decodeFoundations(previous.foundations)
    let foundationModels = decodeModels(previous.foundationModels)
    let foundations = previousFoundations
    if (input.foundations !== undefined) {
      if (!previousFoundations) throw new AccountError(400, 'Este proyecto no tiene bases editables.')
      const proposed = parseInput(ProjectFoundationsSchema, input.foundations)
      if (proposed.dwelling.status !== previousFoundations.dwelling.status || proposed.building.status !== previousFoundations.building.status) throw new AccountError(400, 'La aprobación de modelos se realiza desde el taller.')
      const changedTargets = (['dwelling', 'building'] as const).filter(target => JSON.stringify(proposed[target]) !== JSON.stringify(previousFoundations[target]))
      if (changedTargets.length) {
        if (foundationModels?.levels.length) throw new AccountError(409, 'Pedí las correcciones de la base en el chat del agente.')
        for (const target of changedTargets) {
          proposed[target].status = 'draft'
          if (foundationModels) foundationModels[target] = null
        }
        if (foundationModels && !foundationModels.dwelling && !foundationModels.building) foundationModels = null
        await validateFoundationPlanReferences(user, projectId, proposed)
        foundations = proposed
      }
    }
    if (input.scene !== undefined && previousFoundations && !foundationModels?.levels.length) throw new AccountError(400, 'Primero hay que reconstruir y revisar las bases del proyecto.')
    let scene = input.scene === undefined ? JSON.parse(previous.scene) as ProjectSnapshot | null : await validateScene(user, projectId, input.scene)
    if (input.levels !== undefined || input.activeLevelId !== undefined) {
      if (!foundationModels?.levels.length || !input.activeLevelId || input.levels === undefined) throw new AccountError(400, 'Selección de planta inválida.')
      const levels = parseInput(z.array(z.object({ id: z.string(), name: z.string(), scene: ProjectSnapshotSchema })).max(30), input.levels)
      if (levels.length !== foundationModels.levels.length || new Set(levels.map(level => level.id)).size !== levels.length || levels.some(level => !foundationModels!.levels.some(original => original.id === level.id))) throw new AccountError(400, 'Las plantas se reconstruyen desde el taller.')
      for (const level of levels) level.scene = await validateScene(user, projectId, level.scene)
      const active = levels.find(level => level.id === input.activeLevelId)
      if (!active || (input.scene !== undefined && JSON.stringify(active.scene) !== JSON.stringify(scene))) throw new AccountError(400, 'La escena debe coincidir con la planta activa.')
      foundationModels = { ...foundationModels, activeLevelId: active.id, levels }
      scene = active.scene
    } else if (foundationModels?.activeLevelId && scene) {
      foundationModels.levels = foundationModels.levels.map(level => level.id === foundationModels!.activeLevelId ? { ...level, scene: scene! } : level)
    }
    const name = input.name ?? previous.name
    // A planning or notes update can leave the large design columns untouched.
    // Renames still propagate to every level and the active scene.
    const writeDesign = name !== previous.name || input.scene !== undefined || input.levels !== undefined || input.foundations !== undefined
    if (writeDesign && scene) scene.project = { id: projectId, name }
    if (writeDesign && foundationModels) for (const level of foundationModels.levels) {
      level.scene.project = { id: projectId, name }
      if (scene?.buildingEnergy) level.scene.buildingEnergy = structuredClone(scene.buildingEnergy)
      else delete level.scene.buildingEnergy
    }
    const planning = input.planning === undefined ? undefined : validatePlanning(input.planning, decodePlanning(previous.planning), scene, foundationModels)
    const design = writeDesign ? {
      scene: JSON.stringify(scene),
      foundations: foundations ? JSON.stringify(foundations) : null,
      foundationModels: foundationModels ? JSON.stringify(foundationModels) : null,
    } : null
    return { name, notes: input.notes ?? previous.notes, planning, design }
  }
  async function save(user: User, projectId: string, input: ProjectUpdate): Promise<ProjectDocument> {
    return saveChanges(user, projectId, input, tx => get(user, projectId, tx))
  }
  async function saveChanges<T>(user: User, projectId: string, input: ProjectUpdate, read: (tx: Transaction<AppTables>, wroteDesign: boolean) => Promise<T>) {
    const { name, notes, planning, design } = await prepareUpdate(user, projectId, input)
    // Serialize the final permission check, write and response with membership
    // changes. A later save must never become the response to this revision.
    return db.transaction().execute(async tx => {
      await lockActiveProject(tx, projectId)
      const row = await tx.updateTable('t3_project').set({ name, notes, ...design,
        ...(planning ? { planning: JSON.stringify(planning) } : {}), revision: input.revision + 1, updatedAt: new Date().toISOString() })
        .where('id', '=', projectId).where('revision', '=', input.revision).where('archivedAt', 'is', null)
        .where(eb => eb.or([eb('ownerId', '=', user.id), eb.exists(eb.selectFrom('t3_project_member').select('projectId').whereRef('projectId', '=', 't3_project.id').where('userId', '=', user.id).where('role', '=', 'editor')
          .$if(input.planning !== undefined, query => query.where('canViewBudget', '=', database.bool(true))))]))
        .returning('id').executeTakeFirst()
      if (!row) throw new AccountError(409, 'El proyecto cambió. Recargalo antes de guardar.')
      return read(tx, design !== null)
    })
  }
  async function saveScene(user: User, projectId: string, scene: unknown, expectedRevision: number): Promise<ProjectDocument> {
    return save(user, projectId, { scene, revision: expectedRevision })
  }
  async function applyFoundationVersion(user: User, projectId: string, raw: FoundationVersion, revision: number): Promise<ProjectDocument> {
    await requireAccess(user, projectId, 'write')
    const version = FoundationVersionSchema.parse(raw), project = await get(user, projectId)
    if (project.revision !== revision) throw new AccountError(409, 'El proyecto cambió. Recargalo antes de usar esta versión.')
    if (version.projectId !== projectId || version.status !== 'ready' || !version.candidate || version.candidate.target !== version.target || !version.iterations.at(-1)?.review.passed) throw new AccountError(400, 'Esta versión todavía necesita correcciones.')
    if (!project.foundations || createHash('sha256').update(foundationInputFingerprintValue(project.foundations)).digest('hex') !== version.foundationsFingerprint) throw new AccountError(409, 'Los planos o fuentes cambiaron. Generá una versión con los datos actuales.')
    if (version.candidate.target === 'building' && !version.candidate.dwellingRegistration && project.foundationModels?.building?.candidate.target === 'building' && project.foundationModels.building.candidate.dwellingRegistration) throw new AccountError(409, 'El edificio ya tiene un registro de vivienda. Corregilo explícitamente; no se puede omitir para volver al centrado estimado.')
    if (version.candidate.target === 'building' && version.candidate.dwellingRegistration) {
      const dwelling = project.foundationModels?.dwelling
      if (project.foundations.dwelling.status !== 'ready' || dwelling?.candidate.target !== 'dwelling' || version.candidate.dwellingRegistration.dwellingVersionId !== dwelling.versionId) throw new AccountError(409, 'El registro del edificio corresponde a otra versión de vivienda. Corregilo desde el chat antes de aceptar.')
    }
    const models: FoundationModels = structuredClone(project.foundationModels) ?? { dwelling: null, building: null, activeLevelId: null, levels: [] }
    if (models[version.target]?.versionId === version.id) return project
    models[version.target] = { versionId: version.id, candidate: version.candidate }
    const foundations = structuredClone(project.foundations)
    foundations[version.target].status = 'ready'
    const staleRegistration = models.building?.candidate.target === 'building' && models.building.candidate.dwellingRegistration
      && models.building.candidate.dwellingRegistration.dwellingVersionId !== models.dwelling?.versionId
    // Preserve the earlier assembled scene as history/reference. A changed
    // dwelling needs a reviewed building registration before assembling again.
    if (staleRegistration) foundations.building.status = 'draft'
    let scene = project.scene
    if (foundations.building.status === 'ready' && models.dwelling?.candidate.target === 'dwelling' && models.building?.candidate.target === 'building') {
      models.levels = assembleFoundationScenes(projectId, project.name, models.dwelling.candidate, models.building.candidate)
      if (version.target === 'building' && project.foundations.building.status === 'ready' && project.foundationModels?.levels.length) models.levels = rebaseBuildingFoundation(project.foundationModels, models.levels, models.building.candidate.dwellingRegistration)
      models.activeLevelId = models.levels.some(level => level.id === models.activeLevelId) ? models.activeLevelId : models.levels[0].id
      scene = models.levels.find(level => level.id === models.activeLevelId)!.scene
    }
    return db.transaction().execute(async tx => {
      await lockActiveProject(tx, projectId)
      const updated = await tx.updateTable('t3_project').set({ scene: JSON.stringify(scene), foundations: JSON.stringify(foundations), foundationModels: JSON.stringify(FoundationModelsSchema.parse(models)), revision: revision + 1, updatedAt: new Date().toISOString() })
        .where('id', '=', projectId).where('revision', '=', revision).where('archivedAt', 'is', null)
        .where(eb => eb.or([eb('ownerId', '=', user.id), eb.exists(eb.selectFrom('t3_project_member').select('projectId').whereRef('projectId', '=', 't3_project.id').where('userId', '=', user.id).where('role', '=', 'editor'))]))
        .returning('id').executeTakeFirst()
      if (!updated) throw new AccountError(409, 'El proyecto cambió o ya no podés editarlo.')
      if (project.scene) await tx.insertInto('t3_project_checkpoint').values({ id: randomUUID(), projectId, revision, reason: version.target, document: checkpointDocument(project), createdAt: new Date().toISOString() }).execute()
      return get(user, projectId, tx)
    })
  }
  async function listCheckpoints(user: User, projectId: string) {
    await requireAccess(user, projectId)
    return db.selectFrom('t3_project_checkpoint').select(['id', 'revision', 'reason', 'createdAt']).where('projectId', '=', projectId).orderBy('revision', 'desc').execute()
  }
  async function restoreCheckpoint(user: User, projectId: string, checkpointId: string, revision: number): Promise<ProjectDocument> {
    await requireAccess(user, projectId, 'write')
    const current = await get(user, projectId)
    if (current.revision !== revision) throw new AccountError(409, 'El proyecto cambió. Recargalo antes de restaurar.')
    const checkpoint = await db.selectFrom('t3_project_checkpoint').select('document').where('id', '=', checkpointId).where('projectId', '=', projectId).executeTakeFirst()
    if (!checkpoint) throw new AccountError(404, 'Copia no encontrada.')
    const previous = JSON.parse(checkpoint.document) as ProjectDocument
    const scene = previous.scene ? await validateScene(user, projectId, previous.scene) : null
    const foundationModels = previous.foundationModels ? FoundationModelsSchema.parse(previous.foundationModels) : null
    if (foundationModels) for (const level of foundationModels.levels) await validateScene(user, projectId, level.scene)
    const foundations = previous.foundations ? ProjectFoundationsSchema.parse(previous.foundations) : null
    return db.transaction().execute(async tx => {
      await lockActiveProject(tx, projectId)
      const updated = await tx.updateTable('t3_project').set({ name: previous.name, notes: previous.notes, scene: JSON.stringify(scene), foundations: foundations ? JSON.stringify(foundations) : null, foundationModels: foundationModels ? JSON.stringify(foundationModels) : null, revision: revision + 1, updatedAt: new Date().toISOString() })
        .where('id', '=', projectId).where('revision', '=', revision).where('archivedAt', 'is', null)
        .where(eb => eb.or([eb('ownerId', '=', user.id), eb.exists(eb.selectFrom('t3_project_member').select('projectId').whereRef('projectId', '=', 't3_project.id').where('userId', '=', user.id).where('role', '=', 'editor'))]))
        .returning('id').executeTakeFirst()
      if (!updated) throw new AccountError(409, 'El proyecto cambió o ya no podés editarlo.')
      await tx.insertInto('t3_project_checkpoint').values({ id: randomUUID(), projectId, revision, reason: 'restore', document: checkpointDocument(current), createdAt: new Date().toISOString() }).execute()
      return get(user, projectId, tx)
    })
  }
  const membershipInput = z.object({
    email: z.email().max(254).transform(value => value.toLowerCase()), role: z.enum(['editor', 'viewer']),
    canDuplicate: z.boolean().default(false), canViewBudget: z.boolean().default(false),
  }).strict()
  async function share(owner: User, id: string, input: z.infer<typeof membershipInput>, event: SecurityEvent) {
    await db.transaction().execute(async tx => {
      if ((await lockActiveProject(tx, id)).ownerId !== owner.id) throw new AccountError(403, 'Solo el propietario puede compartir.')
      let lookup = tx.selectFrom('user').select(['id', 'emailVerified', 'suspended']).where('email', '=', input.email)
      if (database.dialect === 'postgres') lookup = lookup.forUpdate()
      const target = await lookup.executeTakeFirst()
      if (!target || target.suspended) throw new AccountError(404, 'No hay una cuenta activa con ese email.')
      event.targetId = target.id
      if (target.id === owner.id) throw new AccountError(400, 'Ya sos propietario de este proyecto.')
      const previous = await tx.selectFrom('t3_project_member').selectAll().where('projectId', '=', id).where('userId', '=', target.id).executeTakeFirst()
      const expands = !previous || (input.role === 'editor' && previous.role !== 'editor') ||
        (input.canDuplicate && !previous.canDuplicate) || (input.canViewBudget && !previous.canViewBudget)
      if (expands && !target.emailVerified) throw new AccountError(422, 'La persona tiene que verificar su correo antes de recibir acceso.')
      const grants = { role: input.role, canDuplicate: database.bool(input.canDuplicate), canViewBudget: database.bool(input.canViewBudget) }
      await tx.insertInto('t3_project_member').values({ projectId: id, userId: target.id, createdAt: new Date().toISOString(), ...grants })
        .onConflict(oc => oc.columns(['projectId', 'userId']).doUpdateSet(grants)).execute()
      await recordSecurity(tx, { ...event, permission: input.role, canDuplicate: input.canDuplicate, canViewBudget: input.canViewBudget })
    })
  }
  async function handle(request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname
    if (!path.startsWith('/api/projects')) return false
    // Project-scoped asset routes belong to the asset API, after its own auth.
    if (/^\/api\/projects\/[^/]+\/assets(?:\/|$)/.test(path)) return false
    if (/^\/api\/projects\/[^/]+\/references(?:\/|$)/.test(path)) return false
    let event: SecurityEvent | undefined
    try {
      accounts.checkRequest(request)
      const user = await accounts.requireUser(request)
      const method = request.method ?? 'GET'
      if (!['GET', 'HEAD'].includes(method)) await accounts.rateLimit(request, 'project-mutation', 60, user.id)
      if (path === '/api/projects' && method === 'GET') {
        const [projects, archived] = await Promise.all([
          list(user),
          db.selectFrom('t3_project').select('id').where('ownerId', '=', user.id).where('archivedAt', 'is not', null).limit(1).executeTakeFirst(),
        ])
        accountJson(response, 200, { projects, ...(archived ? { hasArchived: true } : {}) }); return true
      }
      if (path === '/api/projects/archived' && method === 'GET') { accountJson(response, 200, { projects: await listArchived(user) }); return true }
      if (path === '/api/projects' && method === 'POST') {
        const input = parseInput(z.object({ name: nameSchema, notes: notesSchema.optional(), template: z.literal('t3').optional() }).strict(), await accountBody(request))
        accountJson(response, 201, { project: await create(user, input) }); return true
      }
      const checkpointMatch = /^\/api\/projects\/([a-f0-9-]{36})\/checkpoints(?:\/([a-f0-9-]{36})\/restore)?$/.exec(path)
      if (checkpointMatch) {
        const [, projectId, checkpointId] = checkpointMatch
        if (!checkpointId && method === 'GET') { accountJson(response, 200, { checkpoints: await listCheckpoints(user, projectId) }); return true }
        if (checkpointId && method === 'POST') {
          const input = parseInput(z.object({ revision: revisionSchema }).strict(), await accountBody(request))
          accountJson(response, 200, { project: await restoreCheckpoint(user, projectId, checkpointId, input.revision) }); return true
        }
      }
      const match = /^\/api\/projects\/([a-f0-9-]{36})(?:\/(clone|members|archive|restore)(?:\/([a-zA-Z0-9-]+))?)?$/.exec(path)
      if (!match) throw new AccountError(404, 'Ruta no encontrada.')
      const [, id, action, memberId] = match
      if (method === 'POST' || method === 'DELETE') {
        const operation = action === 'members' ? (memberId ? 'member.revoke' : 'member.grant') :
          action === 'clone' ? 'project.clone' : action === 'archive' ? 'project.archive' :
          action === 'restore' ? 'project.restore' : method === 'DELETE' ? 'project.delete' : null
        if (operation) event = { action: operation, actorId: user.id, projectId: id }
      }
      if (!action && method === 'GET') { await readProject(user, id, request.headers['if-none-match'], response); return true }
      if ((action === 'archive' || action === 'restore') && !memberId && method === 'POST') {
        const input = parseInput(z.object({ revision: revisionSchema }).strict(), await accountBody(request))
        await changeArchive(user, id, input.revision, action === 'archive')
        accountJson(response, 200, { ok: true }); return true
      }
      if (!action && method === 'DELETE') {
        const input = parseInput(z.object({ revision: revisionSchema, confirmName: z.string().min(1).max(120) }).strict(), await accountBody(request))
        await deleteProject(user, id, input.revision, input.confirmName)
        accountJson(response, 200, { ok: true }); return true
      }
      if (!action && method === 'PUT') {
        const input = parseInput(z.object({ revision: revisionSchema, name: nameSchema.optional(), notes: notesSchema.optional(), scene: z.unknown().optional(), foundations: z.unknown().optional(), levels: z.unknown().optional(), activeLevelId: z.string().optional(), planning: z.unknown().optional() }).strict(), await accountBody(request, 4 * 1024 * 1024))
        const result = await saveChanges(user, id, input, async (tx, wroteDesign) => {
          if (wroteDesign || request.headers.prefer !== 'omit-unchanged-design') return { project: await get(user, id, tx) }
          const summary = await savedSummary(user, id, tx)
          return { summary, etag: projectTag(user, summary) }
        })
        if (result.summary) response.setHeader('Preference-Applied', 'omit-unchanged-design')
        accountJson(response, 200, result)
        return true
      }
      if (action === 'clone' && !memberId && method === 'POST') {
        const source = await readable(user).select('p.name').where('p.id', '=', id).executeTakeFirst()
        if (!source) throw new AccountError(404, 'Proyecto no encontrado.')
        const input = parseInput(z.object({ name: nameSchema.optional() }).strict(), await accountBody(request))
        accountJson(response, 201, { project: await create(user, { name: input.name ?? `${source.name.slice(0, 110)} (copia)` }, id) }); return true
      }
      if (action === 'members') {
        await requireAccess(user, id, 'owner')
        if (!memberId && method === 'GET') {
          const members = await db.selectFrom('t3_project_member').innerJoin('user', 'user.id', 't3_project_member.userId')
            .select(['userId', 'user.email', 'user.name', 'user.emailVerified', 't3_project_member.role', 'canDuplicate', 'canViewBudget']).where('projectId', '=', id).execute()
          accountJson(response, 200, { members: members.map(row => ({ ...row, emailVerified: Boolean(row.emailVerified),
            canDuplicate: Boolean(row.canDuplicate), canViewBudget: Boolean(row.canViewBudget) })) }); return true
        }
        if (!memberId && method === 'POST') {
          await share(user, id, parseInput(membershipInput, await accountBody(request)), event!)
          accountJson(response, 200, { ok: true }); return true
        }
        if (memberId && method === 'DELETE') {
          await accountBody(request)
          await db.transaction().execute(async tx => {
            if ((await lockActiveProject(tx, id)).ownerId !== user.id) throw new AccountError(403, 'Solo el propietario puede revocar permisos.')
            const revoked = await tx.deleteFrom('t3_project_member').where('projectId', '=', id).where('userId', '=', memberId).returning('userId').executeTakeFirst()
            if (revoked) await recordSecurity(tx, { action: 'member.revoke', actorId: user.id, projectId: id, targetId: revoked.userId })
          })
          accountJson(response, 200, { ok: true }); return true
        }
      }
      throw new AccountError(404, 'Ruta no encontrada.')
    } catch (error) {
      if (event) await reportSecurity(db, event, error instanceof AccountError ? 'denied' : 'failed')
      if (error instanceof AccountError) accountJson(response, error.status, { error: error.message })
      else accountJson(response, 500, { error: 'No se pudo completar la solicitud de proyecto.' })
    }
    return true
  }
  return { createGenerated, handle, access, requireAccess, get, list, create, save, saveScene, applyFoundationVersion, listCheckpoints, restoreCheckpoint, flushProjectCleanup }
}
export type Projects = Awaited<ReturnType<typeof createProjects>>
