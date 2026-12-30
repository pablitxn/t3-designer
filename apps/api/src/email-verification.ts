import { createHash, randomBytes } from 'node:crypto'
import { createTransport } from 'nodemailer'
import { z } from 'zod'
import { AccountError } from './account-error.ts'
import type { AppDatabase } from './app-database.ts'
import { recordSecurity, reportSecurity } from './security-events.ts'

export type VerificationSender = (email: string, code: string) => Promise<void>

/** Optional server-side transport. No plaintext fallback, external links or attachments. */
export function verificationSender(env: NodeJS.ProcessEnv): VerificationSender | undefined {
  const { T3_SMTP_HOST: host, T3_SMTP_USER: user, T3_SMTP_PASSWORD: pass, T3_SMTP_FROM: from } = env
  if (!(host || user || pass || from || env.T3_SMTP_PORT)) return
  const port = Number(env.T3_SMTP_PORT || '465')
  if (!host || !/^[a-zA-Z0-9.-]{1,253}$/.test(host) || !from || !z.email().safeParse(from).success ||
    !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Configuración SMTP incompleta o inválida.')
  const transport = createTransport({
    host, port, secure: port === 465, requireTLS: true, auth: { user, pass },
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
  })
  return async (email, code) => {
    await transport.sendMail({
      from, to: z.email().parse(email), subject: 'T3 Designer · Verificá tu correo',
      text: 'Ingresá este código en Seguridad de tu cuenta de T3 Designer. Vence en 15 minutos.\n\n' + code +
        '\n\nSi no lo solicitaste, ignorá este mensaje. Nunca compartas el código con otras personas.',
    })
  }
}

type Identity = { id: string; email: string }
const hash = (user: Identity, code: string) => createHash('sha256').update(JSON.stringify([user.id, user.email, code])).digest('hex')
const unavailable = () => new AccountError(400, 'Código inválido, usado o vencido.')

export function emailVerification(database: AppDatabase, send?: VerificationSender) {
  const db = database.db
  async function issue(user: Identity, deliver: VerificationSender, operator = false) {
    const code = randomBytes(16).toString('base64url')
    const codeHash = hash(user, code)
    const createdAt = new Date().toISOString(), expiresAt = new Date(Date.now() + 15 * 60_000).toISOString()
    await db.transaction().execute(async tx => {
      const current = await tx.updateTable('user').set(eb => ({ updatedAt: eb.ref('updatedAt') }))
        .where('id', '=', user.id).where('email', '=', user.email).where('suspended', '=', database.bool(false))
        .where('emailVerified', '=', database.bool(false)).returning('id').executeTakeFirst()
      if (!current) throw new AccountError(409, 'El correo ya está verificado o la cuenta no está disponible.')
      const values = { codeHash, createdAt, expiresAt }
      const issued = await tx.insertInto('t3_email_verification').values({ userId: user.id, ...values })
        .onConflict(oc => oc.column('userId').doUpdateSet(values)
          .where('t3_email_verification.createdAt', '<=', new Date(Date.now() - 60_000).toISOString()))
        .returning('userId').executeTakeFirst()
      if (!issued) throw new AccountError(429, 'Esperá un minuto para pedir otro código.')
    })
    try { await deliver(user.email, code) }
    catch {
      // Invalidate delivery failures without resetting the resend cooldown.
      await db.updateTable('t3_email_verification').set({ codeHash: '' })
        .where('userId', '=', user.id).where('codeHash', '=', codeHash).execute()
      throw new AccountError(503, 'No se pudo entregar el código.')
    }
    await reportSecurity(db, { action: 'email.issue', actorId: operator ? null : user.id, targetId: user.id })
    return { expiresAt }
  }
  async function request(user: Identity) {
    if (!send) throw new AccountError(503, 'Pedí un código al administrador por correo.')
    return issue(user, send)
  }
  async function operatorIssue(email: string, deliver: VerificationSender) {
    const user = await db.selectFrom('user').select(['id', 'email']).where('email', '=', email.trim().toLowerCase()).executeTakeFirst()
    if (!user) throw new AccountError(404, 'Cuenta no encontrada.')
    return issue(user, deliver, true)
  }
  async function confirm(user: Identity, code: string) {
    await db.transaction().execute(async tx => {
      const updated = await tx.updateTable('user').set({ emailVerified: database.bool(true), updatedAt: database.authDate() })
        .where('id', '=', user.id).where('email', '=', user.email).where('suspended', '=', database.bool(false))
        .where('emailVerified', '=', database.bool(false)).returning('id').executeTakeFirst()
      if (!updated) throw unavailable()
      const redeemed = await tx.deleteFrom('t3_email_verification').where('userId', '=', user.id)
        .where('codeHash', '=', hash(user, code)).where('expiresAt', '>', new Date().toISOString())
        .returning('userId').executeTakeFirst()
      if (!redeemed) throw unavailable()
      await recordSecurity(tx, { action: 'email.confirm', actorId: user.id, targetId: user.id })
    })
  }
  async function cancel(user: Identity) {
    await db.transaction().execute(async tx => {
      await tx.updateTable('t3_email_verification').set({ codeHash: '' }).where('userId', '=', user.id).execute()
      await recordSecurity(tx, { action: 'email.cancel', actorId: user.id, targetId: user.id })
    })
  }
  return { request, operatorIssue, confirm, cancel }
}
