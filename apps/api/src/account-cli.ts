import { writeAccountDelivery } from './account-delivery.ts'
import { AccountError } from './account-error.ts'
import { reportSecurity } from './security-events.ts'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createAccounts } from './accounts.ts'
import { openAppDatabase } from './app-database.ts'
import { runtimeConfig } from './config.ts'
import { AssetStore } from './store.ts'

async function main() {
  process.umask(0o077)
  const [action, email] = process.argv.slice(2)
  if (!['bootstrap', 'claim-library', 'recovery', 'verification'].includes(action) || !email) throw new Error('Uso: pnpm account <bootstrap|claim-library|recovery|verification> <email>')
  const root = fileURLToPath(new URL('../../../', import.meta.url))
  const config = await runtimeConfig(root)
  const database = openAppDatabase({ url: config.databaseURL, sqlitePath: resolve(config.accountDirectory, 'accounts.sqlite') })
  try {
    const accounts = await createAccounts({ database, baseURL: config.publicURL, secret: config.secret, production: config.production })
    if (action === 'verification') {
      let output = ''
      await accounts.issueVerification(email, async (_recipient, code) => {
        output = await writeAccountDelivery(config.accountDirectory, 'verification', code)
      })
      console.log(`Código de un solo uso guardado en ${output}. Enviá el código únicamente al correo indicado y eliminá el archivo. Vence en 15 minutos.`)
      return
    }
    if (action === 'claim-library') {
      const user = await database.db.selectFrom('user').select(['id', 'role', 'suspended']).where('email', '=', email.toLowerCase()).executeTakeFirst()
      if (!user || user.suspended || user.role !== 'admin') throw new AccountError(403, 'La biblioteca anterior solo puede asignarse a una cuenta administradora activa.')
      const store = new AssetStore(resolve(config.directory, 'library.sqlite'))
      try { store.claimLegacyLibrary(user.id) } finally { store.close() }
      await reportSecurity(database.db, { action: 'library.claim', targetId: user.id })
      console.log('Biblioteca anterior asignada. Ningún archivo fue movido ni eliminado.')
      return
    }
    const result = action === 'bootstrap' ? await accounts.createBootstrapInvitation(email) : await accounts.createRecovery(email)
    const route = action === 'bootstrap' ? 'invite' : 'recover'
    const output = await writeAccountDelivery(config.accountDirectory, action === 'bootstrap' ? 'bootstrap' : 'recovery',
      `${config.publicURL}/${route}#token=${encodeURIComponent(result.token)}`)
    console.log(`Enlace de un solo uso guardado en ${output}. No se envió ningún email.`)
  } catch (error) {
    await reportSecurity(database.db, { action: action === 'bootstrap' ? 'invite.create' :
      action === 'verification' ? 'email.issue' : action === 'recovery' ? 'recovery.issue' : 'library.claim' },
    error instanceof AccountError && error.status < 500 ? 'denied' : 'failed')
    if (error instanceof AccountError) throw error
    throw new Error('No se pudo completar la operación de cuenta.', { cause: error })
  } finally { await database.close() }
}
void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'No se pudo completar la operación.')
  process.exitCode = 1
})
