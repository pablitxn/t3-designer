import { randomUUID } from 'node:crypto'
import type { Kysely } from 'kysely'
import { z } from 'zod'
import type { AppDatabase, AppTables } from './app-database.ts'
import { AccountError } from './account-error.ts'

const actions = z.enum([
  'sign-in', 'sign-out', 'reauthenticate', 'email.issue', 'email.confirm', 'email.cancel',
  'recovery.issue', 'recovery.reset', 'sessions.revoke', 'account.suspend', 'account.restore',
  'invite.create', 'invite.link', 'invite.accept', 'invite.revoke', 'credits.grant', 'tier.change',
  'member.grant', 'member.revoke', 'project.clone', 'project.archive', 'project.restore', 'project.delete',
  'events.read', 'users.read', 'library.claim', 'budget.alert', 'budget.block',
])
export type SecurityAction = z.infer<typeof actions>
type Permission = 'viewer' | 'editor' | 'standard' | 'premium'
export type SecurityEventRow = {
  id: string; createdAt: string; action: SecurityAction; result: 'success' | 'denied' | 'failed'
  actorId: string | null; targetId: string | null; projectId: string | null
  permission: Permission | null; canDuplicate: number | null; canViewBudget: number | null
}
export type SecurityEvent = {
  action: SecurityAction; actorId?: string | null; targetId?: string; projectId?: string
  permission?: Permission; canDuplicate?: boolean; canViewBudget?: boolean
}
export const SECURITY_RETENTION_DAYS = 90
const uuid = (id: string | null | undefined) => id && z.uuid().safeParse(id).success ? id : null

/** Only accept server-selected event types and opaque database identities.
 * Never serialize an input object, error, request URL or headers to this table. */
export async function recordSecurity(db: Kysely<AppTables>, event: SecurityEvent, result: SecurityEventRow['result'] = 'success') {
  await db.insertInto('t3_security_event').values({
    id: randomUUID(), createdAt: new Date().toISOString(), action: actions.parse(event.action), result,
    actorId: uuid(event.actorId), targetId: uuid(event.targetId), projectId: uuid(event.projectId),
    permission: event.permission ? z.enum(['viewer', 'editor', 'standard', 'premium']).parse(event.permission) : null,
    canDuplicate: event.canDuplicate == null ? null : Number(event.canDuplicate === true),
    canViewBudget: event.canViewBudget == null ? null : Number(event.canViewBudget === true),
  }).execute()
}

// Authentication and local filesystem operations can complete outside an app
// transaction. Logging errors must never turn a completed logout into a failure.
export async function reportSecurity(db: Kysely<AppTables>, event: SecurityEvent, result: SecurityEventRow['result'] = 'success') {
  try { await recordSecurity(db, event, result) }
  catch { console.error('Security event storage temporarily unavailable') }
}

export async function securityHistory(db: Kysely<AppTables>, query: URLSearchParams) {
  const size = 40
  const filter = query.get('result')
  const before = query.get('before')
  let rows = db.selectFrom('t3_security_event').selectAll()
    .where('createdAt', '>=', new Date(Date.now() - SECURITY_RETENTION_DAYS * 86_400_000).toISOString())
  if (filter !== null) {
    if (filter !== 'success' && filter !== 'denied' && filter !== 'failed') throw new AccountError(400, 'Filtro inválido.')
    rows = rows.where('result', '=', filter)
  }
  if (before !== null) {
    const [time, id, ...extra] = before.split('|')
    if (extra.length || !uuid(id) || !z.iso.datetime({ precision: 3 }).safeParse(time).success) throw new AccountError(400, 'Página inválida.')
    rows = rows.where(eb => eb.or([eb('createdAt', '<', time), eb.and([eb('createdAt', '=', time), eb('id', '<', id)])]))
  }
  const page = await rows.orderBy('createdAt', 'desc').orderBy('id', 'desc').limit(size + 1).execute()
  const events = page.slice(0, size).map(row => ({ ...row,
    canDuplicate: row.canDuplicate === null ? null : Boolean(row.canDuplicate),
    canViewBudget: row.canViewBudget === null ? null : Boolean(row.canViewBudget) }))
  const last = events.at(-1)
  return { events, before: page.length > size && last ? last.createdAt + '|' + last.id : null, retentionDays: SECURITY_RETENTION_DAYS }
}

export async function pruneAccountData(database: AppDatabase, now = new Date()) {
  const cutoff = new Date(now.getTime() - SECURITY_RETENTION_DAYS * 86_400_000).toISOString()
  await database.db.transaction().execute(async tx => {
    await tx.deleteFrom('t3_security_event').where('createdAt', '<', cutoff).execute()
    // Bound anonymous noise independently from authenticated audit history.
    const extra = tx.selectFrom('t3_security_event').select('id').where('actorId', 'is', null).where('result', '!=', 'success')
      .orderBy('createdAt', 'desc').orderBy('id', 'desc').limit(2147483647).offset(10000)
    await tx.deleteFrom('t3_security_event').where('id', 'in', extra).execute()
    for (const table of ['t3_email_verification', 't3_recent_auth', 't3_rate_limit', 't3_recovery'] as const) {
      await tx.deleteFrom(table).where('expiresAt', '<=', now.toISOString()).execute()
    }
    await tx.deleteFrom('session').where('expiresAt', '<=', database.authDate(now)).execute()
    // The presence of any user also closes bootstrap. An expired invitation
    // must not keep the original mailbox in the invitation list indefinitely.
    await tx.deleteFrom('t3_bootstrap').where('invitationId', 'in',
      tx.selectFrom('t3_invitation').select('id').where('expiresAt', '<', cutoff)).execute()
    await tx.deleteFrom('t3_invitation').where('expiresAt', '<', cutoff).execute()
    await tx.deleteFrom('t3_invite_redemption').where('linkId', 'in', tx.selectFrom('t3_invite_link').select('id').where('expiresAt', '<', cutoff)).execute()
    await tx.deleteFrom('t3_invite_link').where('expiresAt', '<', cutoff).execute()
  })
}
