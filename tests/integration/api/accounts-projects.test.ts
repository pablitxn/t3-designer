import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage } from 'node:http'
import test from 'node:test'
import pg from 'pg'
import { defaultDesignCustomization, ProjectSnapshotSchema, type HomePlan, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { createAccounts, normalizedIP, rateLimitClientIP } from '../../../apps/api/src/accounts.ts'
import { openAppDatabase } from '../../../apps/api/src/app-database.ts'
import { verificationSender } from '../../../apps/api/src/email-verification.ts'
import { pruneAccountData, type SecurityEventRow } from '../../../apps/api/src/security-events.ts'
import { createProjects, type ProjectDocument, type ProjectAssetReference } from '../../../apps/api/src/projects.ts'
import type { User } from '../../../apps/api/src/accounts.ts'
import { createDefaultBuildingEnergy } from '../../../apps/web/src/energy/model.ts'

interface TestResponse { user: User; token: string; project: ProjectDocument & { scene: ProjectSnapshot }; projects: ProjectDocument[]; hasArchived?: boolean; error?: string; ok?: boolean }
const proxyRequest = (remoteAddress: string, forwarded?: string): IncomingMessage => ({ socket: { remoteAddress }, headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded } }) as IncomingMessage

test('email verification defaults to operator delivery and rejects a partial SMTP configuration', () => {
  assert.equal(verificationSender({}), undefined)
  const options = { T3_SMTP_HOST: 'mail.example.test', T3_SMTP_FROM: 't3@example.test', T3_SMTP_USER: 'sender', T3_SMTP_PASSWORD: 'test-only' }
  for (const invalid of [{ T3_SMTP_HOST: 'mail.example.test' }, { ...options, T3_SMTP_FROM: 'not-an-address' },
    { ...options, T3_SMTP_PORT: '70000' }, { ...options, T3_SMTP_HOST: 'http://example.test' }]) {
    assert.throws(() => verificationSender(invalid), /SMTP/)
  }
  assert.equal(typeof verificationSender(options), 'function')
  assert.equal(typeof verificationSender({ ...options, T3_SMTP_PORT: '587' }), 'function')
})

test('forwarded addresses require exact trusted hops and reject forged or malformed chains', () => {
  const trusted = new Set(['127.0.0.1', '10.0.0.2', '2001:db8::2'])
  assert.equal(normalizedIP('::ffff:127.0.0.1'), '127.0.0.1')
  assert.equal(normalizedIP('::ffff:7f00:1'), '127.0.0.1')
  assert.equal(normalizedIP('2001:0db8:0000::2'), '2001:db8::2')
  assert.equal(normalizedIP('fe80::1%lo'), null)
  assert.equal(rateLimitClientIP(proxyRequest('198.51.100.8', '203.0.113.99'), trusted), '198.51.100.8')
  assert.equal(rateLimitClientIP(proxyRequest('::ffff:127.0.0.1', '198.51.100.8, 10.0.0.2'), trusted), '198.51.100.8')
  assert.equal(rateLimitClientIP(proxyRequest('127.0.0.1', '203.0.113.99, 198.51.100.8, 10.0.0.2'), trusted), '198.51.100.8')
  assert.equal(rateLimitClientIP(proxyRequest('2001:db8::2', '2001:db8::123'), trusted), '2001:db8::123')
  assert.equal(rateLimitClientIP(proxyRequest('127.0.0.1'), trusted), '127.0.0.1')
  for (const invalid of ['', 'bad, 198.51.100.8', '198.51.100.8:80', '198.51.100.8,', Array(11).fill('198.51.100.8').join(',')]) {
    assert.throws(() => rateLimitClientIP(proxyRequest('127.0.0.1', invalid), trusted), /proxy inválida/)
  }
})

for (const dialect of process.env.TEST_DATABASE_URL ? ['sqlite', 'postgres'] : ['sqlite']) {
  test(`invited accounts, private projects and revocation (${dialect})`, async t => {
    const origin = 'http://127.0.0.1:5173'
    let cleanup: (() => Promise<void>) | undefined
    let url: string | undefined
    if (dialect === 'postgres') {
      const parsed = new URL(process.env.TEST_DATABASE_URL!)
      if (!['127.0.0.1', 'localhost'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test')) throw new Error('Use a disposable local *_test PostgreSQL database.')
      const pool = new pg.Pool({ connectionString: parsed.toString() })
      const schema = `t3_test_${randomUUID().replaceAll('-', '')}`
      await pool.query(`CREATE SCHEMA ${schema}`)
      parsed.searchParams.set('options', `-c search_path=${schema}`)
      url = parsed.toString()
      cleanup = async () => { await pool.query(`DROP SCHEMA ${schema} CASCADE`); await pool.end() }
    }
    const database = openAppDatabase({ url })
    const mailbox = new Map<string, string>()
    const accounts = await createAccounts({ database, baseURL: origin, secret: randomUUID() + randomUUID(), trustedProxyIPs: ['::ffff:127.0.0.1', '10.0.0.2'],
      sendVerification: async (address, code) => { mailbox.set(address, code) } })
    const attachments = new Map<string, ProjectAssetReference>()
    const cleanupAttempts: string[] = []
    const projects = await createProjects({ database, accounts,
      purgeProjectData: async projectId => {
        cleanupAttempts.push(projectId)
        return cleanupAttempts.length > 1
      },
      validateAssetReference: async (_user, projectId, asset) => JSON.stringify(attachments.get(`${projectId}:${asset.id}`)) === JSON.stringify(asset),
      cloneAssetReferences: async (_sourceId, targetId, _user, scene, replacements) => {
        const copied = structuredClone(scene)
        for (const asset of copied.assets) {
          if (!asset.url.startsWith('/api/')) continue
          const original = asset.id
          asset.id = randomUUID()
          asset.url = `/api/projects/${targetId}/assets/${asset.id}/files/model.glb`
          asset.repoPath = `private/${asset.id}/model.glb`
          attachments.set(`${targetId}:${asset.id}`, { id: asset.id, url: asset.url, repoPath: asset.repoPath })
          replacements.set(original, asset.id)
        }
        for (const fixtures of [copied.fixtures, ...(copied.editor?.architectures.flatMap(architecture => architecture.layouts.map(layout => layout.fixtures)) ?? [])]) {
          for (const fixture of fixtures) fixture.assetId = replacements.get(fixture.assetId) ?? fixture.assetId
        }
        return copied
      },
    })
    async function existingProject(user: User, name: string) {
      const scene = ProjectSnapshotSchema.parse(JSON.parse(await readFile(new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8')))
      scene.project = { id: randomUUID(), name }
      const project = await projects.createGenerated(user, scene)
      assert.ok(project.scene)
      return { ...project, scene: project.scene }
    }
    const server = createServer((request, response) => {
      void (async () => {
        if (await accounts.handle(request, response) || await projects.handle(request, response)) return
        response.writeHead(404).end()
      })().catch(error => { response.writeHead(500).end(String(error)) })
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = `http://127.0.0.1:${address.port}`
    t.after(async () => { await new Promise<void>(resolve => server.close(() => resolve())); await database.close(); await cleanup?.() })
    const request = async (path: string, options: { method?: string; body?: unknown; cookie?: string; origin?: string } = {}) => {
      const response = await fetch(base + path, {
        method: options.method ?? 'GET',
        headers: { Origin: options.origin ?? origin, ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(options.cookie ? { Cookie: options.cookie } : {}) },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      })
      return { status: response.status, body: await response.json() as TestResponse, cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; '), cookies: response.headers.getSetCookie() }
    }
    const abandoned = await accounts.createBootstrapInvitation('admin@example.test')
    await assert.rejects(accounts.createBootstrapInvitation('admin@example.test'))
    await database.db.updateTable('t3_invitation').set({ expiresAt: '2000-01-01T00:00:00.000Z' }).where('id', '=', abandoned.invitation.id).execute()
    const first = await accounts.createBootstrapInvitation('admin@example.test')
    const accepted = await request('/api/account/accept-invitation', { method: 'POST', body: { token: first.token, email: 'admin@example.test', name: 'Admin', password: 'correct-test-password-123' } })
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body))
    const adminCookie = accepted.cookie
    const admin = accepted.body.user
    assert.equal(admin.role, 'admin')
    const session = await database.db.selectFrom('session').select('expiresAt').where('userId', '=', admin.id).executeTakeFirstOrThrow()
    assert.ok(new Date(session.expiresAt).getTime() <= Date.now() + 8 * 60 * 60_000)
    assert.ok(accepted.cookies.some(cookie => cookie.includes('HttpOnly') && cookie.includes('SameSite=Lax')))
    assert.ok(!accepted.cookies.some(cookie => /Domain=/i.test(cookie)))
    assert.equal((await request('/api/me', { cookie: adminCookie })).status, 200)
    assert.equal((await request('/api/me')).status, 401)

    async function addUser(email: string, name: string) {
      const invite = await request('/api/account/invitations', { method: 'POST', cookie: adminCookie, body: { email } })
      assert.equal(invite.status, 201)
      const result = await request('/api/account/accept-invitation', { method: 'POST', body: { token: invite.body.token, email, name, password: 'correct-test-password-123' } })
      assert.equal(result.status, 200, JSON.stringify(result.body))
      return { user: result.body.user, cookie: result.cookie, token: invite.body.token }
    }
    const alice = await addUser('alice@example.test', 'Alice')
    const bob = await addUser('bob@example.test', 'Bob')

    await t.test('persistent rate limits separate verified clients and ignore spoofed prefixes', async () => {
      await accounts.rateLimit(proxyRequest('198.51.100.8', '203.0.113.10'), 'untrusted-proxy-test', 1)
      await assert.rejects(accounts.rateLimit(proxyRequest('198.51.100.8', '203.0.113.11'), 'untrusted-proxy-test', 1), /Demasiados/)
      await accounts.rateLimit(proxyRequest('127.0.0.1', '198.51.100.8, 10.0.0.2'), 'trusted-proxy-test', 1)
      await accounts.rateLimit(proxyRequest('127.0.0.1', '198.51.100.9, 10.0.0.2'), 'trusted-proxy-test', 1)
      await assert.rejects(accounts.rateLimit(proxyRequest('127.0.0.1', '203.0.113.99, 198.51.100.8, 10.0.0.2'), 'trusted-proxy-test', 1), /Demasiados/)
      await assert.rejects(accounts.rateLimit(proxyRequest('127.0.0.1', 'bad, 198.51.100.10'), 'trusted-proxy-test', 1), /proxy inválida/)
      await accounts.rateLimit(proxyRequest('127.0.0.1', '198.51.100.10'), 'trusted-proxy-test', 1)
    })

    await t.test('invites are hashed, email bound, one-use and atomic', async () => {
      const rows = await database.db.selectFrom('t3_invitation').selectAll().execute()
      assert.ok(rows.every(row => row.tokenHash.length === 64 && !JSON.stringify(row).includes(alice.token)))
      assert.equal((await request('/api/account/accept-invitation', { method: 'POST', body: { token: alice.token, email: 'alice@example.test', name: 'Again', password: 'correct-test-password-123' } })).status, 400)
      const invite = await accounts.createInvitation('single@example.test', admin.id)
      await assert.rejects(accounts.acceptInvitation({ token: invite.token, email: 'wrong@example.test', name: 'Wrong', password: 'correct-test-password-123' }))
      const attempts = await Promise.allSettled([1, 2].map(() => accounts.acceptInvitation({ token: invite.token, email: 'single@example.test', name: 'Once', password: 'correct-test-password-123' })))
      assert.equal(attempts.filter(attempt => attempt.status === 'fulfilled').length, 1)
      assert.equal((await database.db.selectFrom('user').select('id').where('email', '=', 'single@example.test').execute()).length, 1)
      await assert.rejects(accounts.createBootstrapInvitation('otheradmin@example.test'))
      const expired = await accounts.createInvitation('expired@example.test', admin.id)
      await database.db.updateTable('t3_invitation').set({ expiresAt: '2000-01-01T00:00:00.000Z' }).where('id', '=', expired.invitation.id).execute()
      await assert.rejects(accounts.acceptInvitation({ token: expired.token, email: 'expired@example.test', name: 'Expired', password: 'correct-test-password-123' }))
    })

    await t.test('raw signup routes and cross-origin mutations are blocked', async () => {
      assert.equal((await request('/api/auth/sign-up/email', { method: 'POST', body: { email: 'stranger@example.test', password: 'correct-test-password-123', name: 'Stranger' } })).status, 404)
      assert.equal((await request('/api/account/sign-in', { method: 'POST', origin: 'https://evil.example', body: { email: alice.user.email, password: 'correct-test-password-123' } })).status, 403)
      const noOrigin = await fetch(base + '/api/account/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: alice.user.email, password: 'correct-test-password-123' }) })
      assert.equal(noOrigin.status, 403)
      assert.equal((await request('/api/account/users', { cookie: alice.cookie })).status, 403)
    })

    const created = await request('/api/projects', { method: 'POST', cookie: alice.cookie, body: { name: 'Alice home', notes: 'Private notes' } })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    assert.equal(created.body.project.scene, null)
    assert.equal(created.body.project.stage, 'setup')
    assert.equal(created.body.project.foundations?.dwelling.levels.length, 1)
    const project = await existingProject(alice.user, 'Existing Alice home')
    assert.equal(project.scene.project.id, project.id)
    const resource = `/api/projects/${project.id}`
    await t.test('private project isolation includes admin, listing and cloning', async () => {
      assert.equal((await request(resource, { cookie: bob.cookie })).status, 404)
      assert.equal((await request(resource, { cookie: adminCookie })).status, 404)
      assert.equal((await request('/api/projects', { cookie: bob.cookie })).body.projects.length, 0)
      assert.equal((await request(resource + '/clone', { method: 'POST', cookie: bob.cookie, body: {} })).status, 404)
    })
    await t.test('migration preserves earlier grants once, permits reductions and blocks unverified expansions', async () => {
      for (const column of ['canViewBudget', 'canDuplicate'] as const) await database.db.schema.alterTable('t3_project_member').dropColumn(column).execute()
      await database.db.insertInto('t3_project_member').values({ projectId: project.id, userId: bob.user.id, role: 'editor', createdAt: new Date().toISOString() }).execute()
      await database.migrateApp()
      const before = await projects.get(bob.user, project.id)
      assert.equal(before.canViewBudget, true)
      assert.equal(before.canDuplicate, true)
      const change = (flags: object) => request(resource + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role: 'viewer', ...flags } })
      assert.equal((await change({})).status, 200)
      await database.migrateApp()
      const reduced = await projects.get(bob.user, project.id)
      assert.equal(reduced.role, 'viewer')
      assert.equal(reduced.canViewBudget, false)
      assert.equal(reduced.canDuplicate, false)
      for (const grant of [{ role: 'editor' }, { canDuplicate: true }, { canViewBudget: true }]) assert.equal((await change(grant)).status, 422)
      assert.equal((await request(resource + '/members/' + bob.user.id, { method: 'DELETE', cookie: alice.cookie, body: {} })).status, 200)
    })
    const verification = '/api/account/email-verification'
    const verify = (cookie: string, action: string, code?: string) => request(verification, { method: 'POST', cookie, body: { action, code } })
    await t.test('verification binds the mailbox and invalidates canceled, superseded or expired codes', async () => {
      assert.equal((await request(verification)).status, 401)
      const sent = await verify(alice.cookie, 'request')
      assert.equal(sent.status, 200)
      const code = mailbox.get(alice.user.email)!
      assert.ok(code && !JSON.stringify(sent.body).includes(code))
      const challenge = await database.db.selectFrom('t3_email_verification').selectAll().where('userId', '=', alice.user.id).executeTakeFirstOrThrow()
      assert.ok(challenge.codeHash.length === 64 && !JSON.stringify(challenge).includes(code))
      assert.equal((await verify(alice.cookie, 'request')).status, 429)
      assert.equal((await verify(bob.cookie, 'confirm', code)).status, 400)
      await database.db.updateTable('t3_email_verification').set({ createdAt: new Date(Date.now() - 65_000).toISOString() }).where('userId', '=', alice.user.id).execute()
      assert.equal((await verify(alice.cookie, 'request')).status, 200)
      const replacement = mailbox.get(alice.user.email)!
      assert.notEqual(code, replacement)
      assert.equal((await verify(alice.cookie, 'confirm', code)).status, 400)
      assert.equal((await verify(alice.cookie, 'cancel')).status, 200)
      assert.deepEqual((await request(verification, { cookie: alice.cookie })).body, { verified: false, delivery: true, expiresAt: null })
      await assert.rejects(accounts.issueVerification(alice.user.email, async () => assert.fail('cooldown')), /un minuto/)
      assert.equal((await verify(alice.cookie, 'confirm', replacement)).status, 400)
      await database.db.updateTable('t3_email_verification').set({ createdAt: new Date(Date.now() - 65_000).toISOString() }).where('userId', '=', alice.user.id).execute()
      let failedCode = ''
      await assert.rejects(accounts.issueVerification(alice.user.email, async (_, value) => {
        failedCode = value
        throw new Error('confidential transport details')
      }), { message: 'No se pudo entregar el código.' })
      assert.ok(failedCode)
      assert.deepEqual((await request(verification, { cookie: alice.cookie })).body, { verified: false, delivery: true, expiresAt: null })
      assert.equal((await database.db.selectFrom('t3_email_verification').select('codeHash').where('userId', '=', alice.user.id)
        .executeTakeFirstOrThrow()).codeHash, '')
      await accounts.issueVerification(admin.email, async (_, value) => { mailbox.set(admin.email, value) })
      await database.db.updateTable('t3_email_verification').set({ expiresAt: new Date(0).toISOString() }).where('userId', '=', admin.id).execute()
      assert.equal((await verify(adminCookie, 'confirm', mailbox.get(admin.email))).status, 400)
      const rows = await database.db.selectFrom('user').select('emailVerified').execute()
      assert.ok(rows.every(row => !row.emailVerified))
    })
    await t.test('invitation redemption alone is insufficient to receive private projects', async () => {
      const share = await request(resource + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role: 'viewer' } })
      assert.equal(share.status, 422)
      assert.equal((await request(resource, { cookie: bob.cookie })).status, 404)
      let code = ''
      await accounts.issueVerification(bob.user.email, async (address, value) => { assert.equal(address, bob.user.email); code = value })
      const results = await Promise.all([1, 2].map(() => verify(bob.cookie, 'confirm', code)))
      assert.deepEqual(results.map(r => r.status).sort(), [200, 400])
      assert.deepEqual((await request(verification, { cookie: bob.cookie })).body, { verified: true, delivery: true, expiresAt: null })
      assert.equal((await request(resource, { cookie: bob.cookie })).status, 404)
    })
    await t.test('viewer/editor grants, safe clone, optimistic concurrency and revocation', async () => {
      assert.equal((await request(resource + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role: 'viewer', canDuplicate: true } })).status, 200)
      assert.equal((await request(resource, { cookie: bob.cookie })).body.project.role, 'viewer')
      assert.equal((await request(resource, { method: 'PUT', cookie: bob.cookie, body: { revision: 1, name: 'Nope' } })).status, 403)
      const clone = await request(resource + '/clone', { method: 'POST', cookie: bob.cookie, body: {} })
      assert.equal(clone.status, 201)
      assert.equal(clone.body.project.ownerId, bob.user.id)
      assert.equal((await request(`/api/projects/${clone.body.project.id}`, { cookie: alice.cookie })).status, 404)
      await request(resource + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role: 'editor' } })
      assert.equal((await request(resource, { method: 'PUT', cookie: bob.cookie, body: { revision: 1, notes: 'Shared edit' } })).status, 200)
      assert.equal((await request(resource, { method: 'PUT', cookie: alice.cookie, body: { revision: 1, name: 'Stale edit' } })).status, 409)
      assert.equal((await request(resource + '/members', { method: 'POST', cookie: bob.cookie, body: { email: admin.email, role: 'editor' } })).status, 403)
      await request(resource + '/members/' + bob.user.id, { method: 'DELETE', cookie: alice.cookie, body: {} })
      assert.equal((await request(resource, { cookie: bob.cookie })).status, 404)
    })
    await t.test('scene rejects foreign URLs, path changes and mismatched project identity', async () => {
      for (const edit of [
        (scene: typeof project.scene) => { scene.assets[0].url = '/api/projects/other/assets/secret/files/model.glb' },
        (scene: typeof project.scene) => { scene.assets[0].repoPath = '../secret' },
        (scene: typeof project.scene) => { scene.project.id = randomUUID() },
      ]) {
        const scene = structuredClone(project.scene); edit(scene)
        assert.equal((await request(resource, { method: 'PUT', cookie: alice.cookie, body: { revision: 2, scene } })).status, 400)
      }
      assert.equal((await request(resource, { cookie: alice.cookie })).body.project.revision, 2)
    })
    await t.test('editor variants persist and every inactive layout validates its assets', async () => {
      const scene = structuredClone(project.scene)
      scene.fixtures = []
      scene.editor = { schemaVersion: 1, activeArchitectureId: 'original', architectures: [{ id: 'original', name: 'Original', apartment: structuredClone(scene.apartment), partitionWallIds: [], activeLayoutId: 'active', layouts: [{ id: 'active', name: 'Active', fixtures: [] }, { id: 'inactive', name: 'Inactive', fixtures: [] }] }] }
      const saved = await request(resource, { method: 'PUT', cookie: alice.cookie, body: { revision: 2, scene } })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      assert.deepEqual(saved.body.project.scene.editor, scene.editor)
      scene.editor.architectures[0].layouts[1].fixtures = [{ ...project.scene.fixtures[0], position: [1, 0, 1], assetId: 'someone-elses-asset' }]
      assert.equal((await request(resource, { method: 'PUT', cookie: alice.cookie, body: { revision: 3, scene } })).status, 400)
    })
    const planning: HomePlan = { currency: 'EUR', limitCents: 50000, items: [{
      id: 'oven', name: 'Oven', category: 'appliances', room: 'Kitchen', status: 'wish', quantityMillis: 1000, unit: 'each',
      unitCents: 35000, spentCents: null, supplier: 'Local store', link: 'https://example.test/oven', notes: 'Compare', model: null,
    }] }
    const planner = await addUser('planner@example.test', 'Planning owner')
    await t.test('a partial save preserves scene data and model links, rejects stale revisions and propagates renames', async () => {
      const original = await existingProject(planner.user, 'Planning updates')
      const path = '/api/projects/' + original.id
      const model = { assetId: original.scene.assets[0].id, levelId: null }
      const linked = { ...planning, items: [{ ...planning.items[0], model }] }
      const put = (body: object) => request(path, { method: 'PUT', cookie: planner.cookie, body })
      const saved = await put({ revision: original.revision, planning: linked })
      assert.equal(saved.status, 200)
      assert.deepEqual(saved.body.project.scene, original.scene)
      assert.deepEqual(saved.body.project.planning, linked)
      assert.equal((await put({ revision: original.revision, planning })).status, 409)
      const invalid = { ...planning.items[0], model: { ...model, assetId: 'not-in-project' } }
      const revision = saved.body.project.revision
      assert.equal((await put({ revision, planning: { ...planning, items: [invalid] } })).status, 400)
      const renamed = await put({ revision, name: 'Updated name' })
      assert.equal(renamed.status, 200)
      assert.deepEqual(renamed.body.project.scene, { ...original.scene, project: { id: original.id, name: 'Updated name' } })
      assert.deepEqual(renamed.body.project.planning, linked)
    })
    await t.test('opt-in save responses reuse only an unchanged design and return live budget permissions', async context => {
      const original = await existingProject(planner.user, 'Compact updates')
      const path = '/api/projects/' + original.id
      const prefer = 'omit-unchanged-design'
      const put = async (cookie: string, body: object) => {
        const response = await fetch(base + path, { method: 'PUT', body: JSON.stringify(body),
          headers: { Origin: origin, Cookie: cookie, Prefer: prefer, 'Content-Type': 'application/json' } })
        assert.equal(response.headers.get('cache-control'), 'no-store')
        return { status: response.status, applied: response.headers.get('preference-applied'),
          data: await response.json() as { project?: ProjectDocument; summary?: Partial<ProjectDocument>; etag?: string } }
      }
      const saved = await put(planner.cookie, { revision: 1, planning })
      assert.equal(saved.status, 200)
      assert.equal(saved.applied, prefer)
      assert.deepEqual(saved.data.summary?.planning, planning)
      assert.equal(saved.data.summary?.revision, 2)
      assert.equal(saved.data.project, undefined)
      assert.ok(saved.data.etag && saved.data.summary)
      for (const key of ['scene', 'foundations', 'foundationModels']) assert.ok(!(key in saved.data.summary))
      const recheck = await fetch(base + path, { headers: { Origin: origin, Cookie: planner.cookie, 'If-None-Match': saved.data.etag } })
      assert.equal(recheck.status, 304)
      assert.equal((await put(planner.cookie, { revision: 1, notes: 'Stale' })).status, 409)
      const grant = { email: bob.user.email, role: 'editor', canViewBudget: false, canDuplicate: false }
      assert.equal((await request(path + '/members', { cookie: planner.cookie, method: 'POST', body: grant })).status, 200)
      assert.equal((await put(bob.cookie, { revision: 2, planning })).status, 403)
      const notes = await put(bob.cookie, { revision: 2, notes: 'Review upstairs' })
      assert.equal(notes.status, 200)
      assert.equal(notes.data.summary?.role, 'editor')
      assert.equal(notes.data.summary?.canViewBudget, false)
      assert.ok(notes.data.summary && !('planning' in notes.data.summary))
      const renamed = await put(planner.cookie, { revision: 3, name: 'New name' })
      assert.equal(renamed.applied, null)
      assert.equal(renamed.data.project?.scene?.project.name, 'New name')
      assert.deepEqual(renamed.data.project?.planning, planning)
      const design = await put(planner.cookie, { revision: 4, scene: renamed.data.project?.scene })
      assert.equal(design.applied, null)
      assert.deepEqual(design.data.project?.scene, renamed.data.project?.scene)
      const model = { assetId: original.scene.assets[0].id, levelId: null }
      const item = { ...planning.items[0], model }
      const linked = await put(planner.cookie, { revision: 5, planning: { ...planning, items: [item] } })
      assert.equal(linked.applied, prefer)
      assert.deepEqual(linked.data.summary?.planning?.items[0].model, model)
      const update = { ...planning, items: [{ ...item, unitCents: 32000 }] }
      const priced = await put(planner.cookie, { revision: 6, planning: update })
      assert.equal(priced.applied, prefer)
      assert.deepEqual(priced.data.summary?.planning, update)
      assert.equal(priced.data.summary?.stage, 'ready')
      for (const invalid of [{ ...model, assetId: 'missing' }, { ...model, levelId: 'other-floor' }]) {
        const result = await put(planner.cookie, { revision: 7, planning: { ...planning, items: [{ ...item, model: invalid }] } })
        assert.equal(result.status, 400)
      }
      assert.equal((await put(planner.cookie, { revision: 7, activeLevelId: 'other-floor' })).status, 400)
      const stored = await projects.get(planner.user, original.id)
      assert.equal(stored.revision, 7)
      assert.deepEqual(stored.planning, update)
      assert.deepEqual(stored.scene, design.data.project?.scene)
      await context.test('a compact note and a rename competing for one revision cannot overwrite each other', async () => {
        const [note, rename] = await Promise.all([
          put(planner.cookie, { revision: 7, notes: 'Concurrent note' }),
          put(planner.cookie, { revision: 7, name: 'Concurrent rename' }),
        ])
        assert.deepEqual([note.status, rename.status].sort(), [200, 409])
        const final = await projects.get(planner.user, original.id)
        assert.equal(final.revision, 8)
        assert.deepEqual(final.planning, update)
        if (note.status === 200) {
          assert.equal(note.applied, prefer)
          assert.equal(note.data.summary?.revision, final.revision)
          assert.equal(final.notes, 'Concurrent note')
          assert.equal(final.name, stored.name)
          assert.deepEqual(final.scene, stored.scene)
        } else {
          assert.equal(rename.applied, null)
          assert.equal(final.notes, stored.notes)
          assert.equal(final.scene?.project.name, 'Concurrent rename')
          assert.deepEqual(rename.data.project, final)
        }
      })
    })
    await t.test('conditional reads recheck the account, role, both grants and project revision without caching private data', async () => {
      const original = await projects.create(planner.user, { name: 'Conditional reads' })
      const path = '/api/projects/' + original.id
      await projects.save(planner.user, original.id, { revision: 1, planning })
      const grant = async (role: 'editor' | 'viewer', canViewBudget: boolean, canDuplicate: boolean) => {
        const body = { email: bob.user.email, role, canViewBudget, canDuplicate }
        assert.equal((await request(path + '/members', { cookie: planner.cookie, method: 'POST', body })).status, 200)
      }
      const read = async (cookie: string, previous?: string) => {
        const response = await fetch(base + path, { headers: { Origin: origin, Cookie: cookie, ...(previous ? { 'If-None-Match': previous } : {}) } })
        const tag = response.headers.get('etag')
        const body = await response.text()
        assert.equal(response.headers.get('cache-control'), 'no-store')
        if (response.status === 304) assert.equal(body, '')
        if (response.status === 200) assert.ok(tag && !tag.includes(original.id) && !tag.includes(bob.user.id))
        return { status: response.status, tag: tag ?? '', project: body ? (JSON.parse(body) as TestResponse).project : undefined }
      }
      await grant('editor', true, true)
      const first = await read(bob.cookie)
      assert.deepEqual(first.project?.planning, planning)
      assert.deepEqual(await read(bob.cookie, first.tag), { status: 304, tag: first.tag, project: undefined })
      assert.equal((await read(bob.cookie, '"old", ' + first.tag.slice(2))).status, 304)
      assert.equal((await read(bob.cookie, '*')).status, 304)
      assert.equal((await read(adminCookie, '*')).status, 404)
      assert.equal((await read(planner.cookie, first.tag)).status, 200)
      assert.equal((await read(adminCookie, first.tag)).status, 404)
      assert.equal((await read('', first.tag)).status, 401)
      await grant('editor', false, true)
      const reduced = await read(bob.cookie, first.tag)
      assert.equal(reduced.project?.revision, 2)
      assert.equal(reduced.project?.canViewBudget, false)
      assert.ok(reduced.project && !('planning' in reduced.project))
      await grant('editor', false, false)
      const restricted = await read(bob.cookie, reduced.tag)
      assert.equal(restricted.project?.canDuplicate, false)
      await grant('viewer', false, false)
      const viewer = await read(bob.cookie, restricted.tag)
      assert.equal(viewer.project?.role, 'viewer')
      assert.equal(viewer.project?.revision, 2)
      await projects.save(planner.user, original.id, { revision: 2, notes: 'Updated' })
      const changed = await read(bob.cookie, viewer.tag)
      assert.equal(changed.project?.notes, 'Updated')
      assert.equal((await read(bob.cookie, changed.tag)).status, 304)
      assert.equal((await request(path + '/members/' + bob.user.id, { method: 'DELETE', cookie: planner.cookie, body: {} })).status, 200)
      assert.equal((await read(bob.cookie, changed.tag)).status, 404)
      const owner = await read(planner.cookie)
      assert.equal((await request(path + '/archive', { method: 'POST', cookie: planner.cookie, body: { revision: 3 } })).status, 200)
      assert.equal((await read(planner.cookie, owner.tag)).status, 404)
      assert.equal((await request(path + '/restore', { method: 'POST', cookie: planner.cookie, body: { revision: 4 } })).status, 200)
      assert.equal((await read(planner.cookie, owner.tag)).project?.revision, 5)
    })
    await t.test('design access, independent copies and financial information are distinct rights', async () => {
      const original = await projects.create(alice.user, { name: 'Permissions' })
      const path = '/api/projects/' + original.id
      await projects.save(alice.user, original.id, { revision: 1, planning })
      const grant = (flags: object) => request(path + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role: 'editor', ...flags } })
      const clone = () => request(path + '/clone', { method: 'POST', cookie: bob.cookie, body: {} })
      assert.equal((await grant({})).status, 200)
      const read = (await request(path, { cookie: bob.cookie })).body.project
      assert.equal(read.canViewBudget, false)
      assert.equal(read.canDuplicate, false)
      assert.ok(!('planning' in read))
      assert.equal((await clone()).status, 403)
      await assert.rejects(projects.create(bob.user, { name: 'Blocked' }, original.id), { status: 403 })
      assert.equal((await request(path, { method: 'PUT', cookie: bob.cookie, body: { revision: 2, planning } })).status, 403)
      const saved = await request(path, { method: 'PUT', cookie: bob.cookie, body: { revision: 2, notes: 'Design change' } })
      assert.equal(saved.status, 200)
      assert.ok(!('planning' in saved.body.project))
      assert.deepEqual((await projects.get(alice.user, original.id)).planning, planning)
      assert.equal((await grant({ role: 'viewer', canViewBudget: true })).status, 200)
      assert.deepEqual((await projects.get(bob.user, original.id)).planning, planning)
      assert.equal((await clone()).status, 403)
      assert.equal((await grant({ role: 'viewer', canDuplicate: true })).status, 200)
      const copy = await clone()
      assert.equal(copy.status, 201)
      assert.ok(!('planning' in copy.body.project))
      const listed = (await projects.list(bob.user)).find(item => item.id === original.id)!
      assert.equal(listed.canDuplicate, true)
      assert.equal(listed.canViewBudget, false)
      assert.equal((await request(path + '/members/' + bob.user.id, { method: 'DELETE', cookie: alice.cookie, body: {} })).status, 200)
      assert.equal((await clone()).status, 404)
      assert.equal((await projects.get(bob.user, copy.body.project.id)).planning, undefined)
    })
    await t.test('plans work before modeling and share the project revision and permissions', async () => {
      const path = `/api/projects/${created.body.project.id}`
      const save = (cookie: string, revision: number, plan: unknown) => request(path, { method: 'PUT', cookie, body: { revision, planning: plan } })
      assert.equal((await save(bob.cookie, 1, planning)).status, 404)
      assert.equal((await save(alice.cookie, 1, { ...planning, items: [...planning.items, ...planning.items] })).status, 400)
      assert.equal((await save(alice.cookie, 1, { ...planning, items: [{ ...planning.items[0], model: { levelId: null, assetId: 'foreign' } }] })).status, 400)
      assert.equal((await save(alice.cookie, 1, planning)).status, 200)
      const opened = await request(path, { cookie: alice.cookie })
      assert.equal(opened.body.project.scene, null)
      assert.deepEqual(opened.body.project.planning, planning)
      assert.ok((await request('/api/projects', { cookie: alice.cookie })).body.projects.every(item => !('planning' in item)))
      const grant = (role: 'viewer' | 'editor') => request(path + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role, canViewBudget: true, canDuplicate: true } })
      await grant('viewer')
      assert.deepEqual((await request(path, { cookie: bob.cookie })).body.project.planning, planning)
      assert.equal((await save(bob.cookie, 2, planning)).status, 403)
      await grant('editor')
      const updated = { ...planning, limitCents: 0 }
      assert.equal((await save(bob.cookie, 2, updated)).status, 200)
      assert.equal((await save(alice.cookie, 2, planning)).status, 409)
      const legacySave = await request(path, { cookie: alice.cookie, method: 'PUT', body: { revision: 3, name: 'Home' } })
      assert.deepEqual(legacySave.body.project.planning, updated)
      await request(path + '/members/' + bob.user.id, { method: 'DELETE', cookie: alice.cookie, body: {} })
      assert.equal((await request(path, { cookie: bob.cookie })).status, 404)
      await database.migrateApp()
      assert.deepEqual((await request(path, { cookie: alice.cookie })).body.project.planning, updated)
    })
    await t.test('private assets require exact grants and clone rewrites every layout and planning link', async () => {
      const scene = (await request(resource, { cookie: alice.cookie })).body.project.scene
      const asset = { ...scene.assets[0], id: randomUUID() }
      asset.url = `/api/projects/${project.id}/assets/${asset.id}/files/model.glb`
      asset.repoPath = `private/${asset.id}/model.glb`
      scene.assets.push(asset)
      scene.editor!.architectures[0].layouts[1].fixtures.push({ ...project.scene.fixtures[0], position: [1, 0, 1], assetId: asset.id })
      assert.equal((await request(resource, { method: 'PUT', cookie: alice.cookie, body: { revision: 3, scene } })).status, 400)
      attachments.set(`${project.id}:${asset.id}`, { id: asset.id, url: asset.url, repoPath: asset.repoPath })
      const linked = { ...planning, items: [{ ...planning.items[0], model: { levelId: null, assetId: asset.id } }] }
      const saved = await request(resource, { method: 'PUT', cookie: alice.cookie, body: { revision: 3, scene, planning: linked } })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      assert.equal(saved.body.project.scene.assets.at(-1)!.url, asset.url)
      assert.equal(saved.body.project.scene.assets.at(-1)!.repoPath, asset.repoPath)
      const cloned = await request(resource + '/clone', { method: 'POST', cookie: alice.cookie, body: {} })
      assert.equal(cloned.status, 201, JSON.stringify(cloned.body))
      const privateAsset = cloned.body.project.scene.assets.find(candidate => candidate.url.startsWith('/api/'))!
      assert.notEqual(privateAsset.id, asset.id)
      assert.ok(privateAsset.url.includes(cloned.body.project.id))
      assert.equal(cloned.body.project.scene.editor!.architectures[0].layouts[1].fixtures[0].assetId, privateAsset.id)
      assert.equal(cloned.body.project.planning?.items[0].model?.assetId, privateAsset.id)
      assert.equal((await request(`/api/projects/${cloned.body.project.id}`, { method: 'PUT', cookie: alice.cookie, body: { revision: 1, planning: { ...planning, items: [] } } })).status, 200)
      assert.deepEqual((await request(resource, { cookie: alice.cookie })).body.project.planning, linked)
      assert.equal((await request(resource, { cookie: alice.cookie })).body.project.scene.assets.at(-1)!.id, asset.id)
    })
    await t.test('design alternatives and lamp emitters survive authenticated save, reload and clone while viewers cannot modify them', async () => {
      const createdDesign = await existingProject(alice.user, 'Lighting study')
      const design = createdDesign.scene, designResource = `/api/projects/${createdDesign.id}`
      const fixture = design.fixtures[0]
      fixture.light = { enabled: true, kelvin: 2700, lumens: 700, offset: [0, .5, 0] }
      design.assets.find(asset => asset.id === fixture.assetId)!.light = structuredClone(fixture.light)
      design.customization = defaultDesignCustomization()
      design.customization.wallColors[design.apartment.walls[0].id] = '#e6d6c4'
      design.customization.floors[design.apartment.rooms[0].id] = { material: 'parquet', color: '#bc8855' }
      design.customization.doors[design.apartment.doors[0].id] = { style: 'glazed', color: '#fafafa', openness: .5 }
      design.customization.windows[design.apartment.windows[0].id] = { style: 'sliding', frameColor: '#303030', covering: 'blind', coveringColor: '#eeeedd', closure: .7 }
      design.customization.lighting.lights.push({ id: 'ceiling', name: 'Ceiling', roomId: fixture.roomId, enabled: true, kelvin: 4000, lumens: 1200, position: [fixture.position[0], 2, fixture.position[2]] })
      const evening = structuredClone(design.customization)
      evening.renovations = { backlitMirror: true, bathroomTerrazzo: true, kitchenTerrazzo: false, wardrobe: true }
      evening.lighting.naturalEnabled = false
      evening.lighting.lights[0].kelvin = 2200
      design.editor = { schemaVersion: 1, activeArchitectureId: 'original', architectures: [{
        id: 'original', name: 'Original', apartment: structuredClone(design.apartment), partitionWallIds: [], activeLayoutId: 'day', layouts: [
          { id: 'day', name: 'Day', fixtures: structuredClone(design.fixtures), customization: structuredClone(design.customization) },
          { id: 'evening', name: 'Evening', fixtures: structuredClone(design.fixtures), customization: evening },
        ],
      }] }
      const saved = await request(designResource, { method: 'PUT', cookie: alice.cookie, body: { revision: 1, scene: design } })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      const reloaded = await request(designResource, { cookie: alice.cookie })
      assert.equal(reloaded.status, 200)
      assert.deepEqual(reloaded.body.project.scene, design, 'HTTP JSON and database serialization retain all design fields and local light offsets')
      assert.equal((await request(designResource + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role: 'viewer', canDuplicate: true } })).status, 200)
      const viewer = await request(designResource, { cookie: bob.cookie })
      assert.deepEqual(viewer.body.project.scene, design)
      const forbidden = structuredClone(design)
      forbidden.customization!.lighting.naturalEnabled = false
      forbidden.editor!.architectures[0].layouts[0].customization!.lighting.naturalEnabled = false
      assert.equal((await request(designResource, { method: 'PUT', cookie: bob.cookie, body: { revision: 2, scene: forbidden } })).status, 403)
      const invalid = structuredClone(design)
      invalid.editor!.architectures[0].layouts[1].customization!.wallColors['missing-wall'] = '#000000'
      assert.equal((await request(designResource, { method: 'PUT', cookie: alice.cookie, body: { revision: 2, scene: invalid } })).status, 400)
      assert.equal((await request(designResource, { cookie: alice.cookie })).body.project.revision, 2)
      const clone = await request(designResource + '/clone', { method: 'POST', cookie: bob.cookie, body: { name: 'My lighting study' } })
      assert.equal(clone.status, 201, JSON.stringify(clone.body))
      assert.equal(clone.body.project.ownerId, bob.user.id)
      assert.deepEqual(clone.body.project.scene, { ...design, project: { id: clone.body.project.id, name: 'My lighting study' } })
      assert.deepEqual((await request(`/api/projects/${clone.body.project.id}`, { cookie: bob.cookie })).body.project.scene, clone.body.project.scene)
      assert.deepEqual((await request(designResource, { cookie: alice.cookie })).body.project.scene, design, 'clone and rejected mutations preserve the source')
    })
    await t.test('building energy survives save, reload and clone with revision and viewer protection', async () => {
      const created = await existingProject(alice.user, 'Rooftop energy')
      const scene = created.scene
      const energyResource = `/api/projects/${created.id}`
      scene.buildingEnergy = createDefaultBuildingEnergy(scene.site.targetId)
      scene.buildingEnergy.installation.panelCount = 8
      const saved = await request(energyResource, { method: 'PUT', cookie: alice.cookie, body: { revision: 1, scene } })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      const reloaded = await request(energyResource, { cookie: alice.cookie })
      assert.deepEqual(reloaded.body.project.scene.buildingEnergy, scene.buildingEnergy)
      assert.equal((await request(energyResource, { method: 'PUT', cookie: alice.cookie, body: { revision: 1, scene } })).status, 409)
      const foreign = structuredClone(scene)
      foreign.buildingEnergy!.buildingId = 'different-building'
      assert.equal((await request(energyResource, { method: 'PUT', cookie: alice.cookie, body: { revision: 2, scene: foreign } })).status, 400)
      assert.equal((await request(energyResource + '/members', { method: 'POST', cookie: alice.cookie, body: { email: bob.user.email, role: 'viewer', canDuplicate: true } })).status, 200)
      assert.deepEqual((await request(energyResource, { cookie: bob.cookie })).body.project.scene.buildingEnergy, scene.buildingEnergy)
      assert.equal((await request(energyResource, { method: 'PUT', cookie: bob.cookie, body: { revision: 2, scene } })).status, 403)
      const cloned = await request(energyResource + '/clone', { method: 'POST', cookie: alice.cookie, body: {} })
      assert.equal(cloned.status, 201)
      assert.deepEqual(cloned.body.project.scene.buildingEnergy, scene.buildingEnergy)
      assert.equal(cloned.body.project.revision, 1)
      assert.equal((await request(energyResource, { cookie: alice.cookie })).body.project.revision, 2)
    })
    await t.test('upgrading a database created before archiving leaves existing projects active and unchanged', async () => {
      const current = await projects.get(alice.user, project.id)
      await database.db.schema.alterTable('t3_project').dropColumn('archivedAt').execute()
      await database.migrateApp()
      await database.migrateApp()
      assert.deepEqual(await projects.get(alice.user, current.id), current)
      assert.ok((await projects.list(alice.user)).some(item => item.id === current.id))
      assert.deepEqual((await request('/api/projects/archived', { cookie: alice.cookie })).body.projects, [])
    })
    await t.test('only owners can archive and restore, with grants and planning intact and stale saves rejected', async () => {
      const owner = await addUser('archive@example.test', 'Archive owner')
      const name = 'Estudio · Nº 2'
      const original = await projects.create(owner.user, { name, notes: 'Keep my notes' })
      await projects.save(owner.user, original.id, { revision: 1, planning })
      const path = '/api/projects/' + original.id
      const change = (cookie: string, action: 'archive' | 'restore', revision: number) =>
        request(path + '/' + action, { cookie, method: 'POST', body: { revision } })
      const archive = (cookie: string) => request('/api/projects/archived', { cookie })
      const listed = async (cookie: string) => (await request('/api/projects', { cookie })).body.projects.some(item => item.id === original.id)
      const remove = (cookie: string, revision: number, confirmName?: string) =>
        request(path, { cookie, method: 'DELETE', body: { revision, confirmName } })
      assert.equal((await archive('')).status, 401)
      assert.equal((await change(adminCookie, 'archive', 2)).status, 404)
      assert.equal((await remove(adminCookie, 2, name)).status, 404)
      for (const role of ['viewer', 'editor']) {
        assert.equal((await request(path + '/members', { cookie: owner.cookie, method: 'POST', body: { email: bob.user.email, role, canViewBudget: true, canDuplicate: true } })).status, 200)
        assert.equal((await change(bob.cookie, 'archive', 2)).status, 403)
        assert.equal((await remove(bob.cookie, 2, name)).status, 403)
      }
      const clone = (await request(path + '/clone', { method: 'POST', cookie: bob.cookie, body: {} })).body.project
      assert.equal(await listed(bob.cookie), true)
      assert.equal((await change(owner.cookie, 'archive', 1)).status, 409)
      assert.equal((await change(owner.cookie, 'restore', 2)).status, 409)
      assert.equal((await change(owner.cookie, 'archive', 2)).status, 200)
      await database.migrateApp()
      assert.equal(await listed(owner.cookie), false)
      assert.equal(await listed(bob.cookie), false)
      assert.equal((await request('/api/projects', { cookie: owner.cookie })).body.hasArchived, true)
      assert.equal((await request('/api/projects', { cookie: bob.cookie })).body.hasArchived, undefined)
      await projects.create(owner.user, { name: 'Another project' })
      assert.equal((await request('/api/projects', { cookie: owner.cookie })).body.hasArchived, true)
      const archived = (await archive(owner.cookie)).body.projects
      assert.equal(archived.length, 1)
      assert.deepEqual(Object.keys(archived[0]).sort(), ['archivedAt', 'id', 'name', 'revision'])
      assert.equal(archived[0].name, name)
      assert.equal(archived[0].revision, 3)
      for (const cookie of [adminCookie, bob.cookie]) {
        assert.deepEqual((await archive(cookie)).body.projects, [])
        assert.equal((await change(cookie, 'restore', 3)).status, 404)
        assert.equal((await remove(cookie, 3, name)).status, 404)
      }
      for (const cookie of [owner.cookie, bob.cookie]) {
        for (const route of ['', '/members', '/checkpoints']) assert.equal((await request(path + route, { cookie })).status, 404)
        assert.equal((await request(path, { cookie, method: 'PUT', body: { revision: 3, notes: 'Blocked' } })).status, 404)
        assert.equal((await request(path + '/clone', { cookie, method: 'POST', body: {} })).status, 404)
      }
      assert.equal(await projects.access(owner.user, original.id), null)
      assert.equal((await change(owner.cookie, 'restore', 2)).status, 409)
      assert.equal((await change(owner.cookie, 'restore', 3)).status, 200)
      assert.deepEqual((await archive(owner.cookie)).body.projects, [])
      assert.equal((await request('/api/projects', { cookie: owner.cookie })).body.hasArchived, undefined)
      assert.equal(await listed(owner.cookie), true)
      assert.equal(await listed(bob.cookie), true)
      const restored = await projects.get(bob.user, original.id)
      assert.equal(restored.role, 'editor')
      assert.equal(restored.notes, original.notes)
      assert.deepEqual(restored.planning, planning)
      assert.equal(restored.revision, 4)
      assert.equal((await request(path, { cookie: bob.cookie, method: 'PUT', body: { revision: 2, notes: 'Stale' } })).status, 409)
      await database.db.insertInto('t3_project_checkpoint').values({ id: randomUUID(), projectId: original.id, revision: 1,
        reason: 'restore', document: JSON.stringify(original), createdAt: new Date().toISOString() }).execute()
      assert.equal((await change(owner.cookie, 'archive', 4)).status, 200)
      assert.equal((await remove(owner.cookie, 4, name)).status, 409)
      assert.equal((await remove(owner.cookie, 5, name)).status, 200)
      assert.equal((await remove(owner.cookie, 5, name)).status, 404)
      assert.equal((await change(owner.cookie, 'restore', 5)).status, 404)
      assert.deepEqual((await archive(owner.cookie)).body.projects, [])
      for (const table of ['t3_project_member', 't3_project_checkpoint'] as const) {
        assert.deepEqual(await database.db.selectFrom(table).select('projectId').where('projectId', '=', original.id).execute(), [])
      }
      assert.deepEqual(cleanupAttempts, [original.id])
      await projects.flushProjectCleanup()
      await projects.flushProjectCleanup()
      assert.deepEqual(cleanupAttempts, [original.id, original.id])
      assert.deepEqual((await projects.get(bob.user, clone.id)).planning, planning)
    })
    await t.test('permanent deletion requires the current revision, exact name and owner even when names repeat', async () => {
      const name = 'Étage · 12'
      const original = await projects.create(alice.user, { name })
      const other = await projects.create(alice.user, { name })
      const path = '/api/projects/' + original.id
      const remove = (body: unknown) => request(path, { method: 'DELETE', cookie: alice.cookie, body })
      const confirmation = { revision: 1, confirmName: name }
      assert.equal((await request(path, { method: 'DELETE', body: confirmation })).status, 401)
      assert.equal((await request(path, { method: 'DELETE', cookie: alice.cookie, origin: 'https://other.example', body: confirmation })).status, 403)
      for (const body of [{ revision: 1 }, { confirmName: name }, { ...confirmation, force: true },
        ...['', 'Etage · 12', name.toLowerCase(), name + ' ', ' ' + name].map(confirmName => ({ revision: 1, confirmName }))]) {
        assert.equal((await remove(body)).status, 400)
      }
      await projects.save(alice.user, original.id, { revision: 1, notes: 'Newer save' })
      assert.equal((await remove(confirmation)).status, 409)
      assert.equal((await projects.get(alice.user, original.id)).notes, 'Newer save')
      const responses = await Promise.all([1, 2].map(() => remove({ ...confirmation, revision: 2 })))
      assert.equal(responses.filter(response => response.status === 200).length, 1)
      assert.ok(responses.every(response => [200, 404, 409].includes(response.status)))
      assert.equal((await request(path, { cookie: alice.cookie })).status, 404)
      assert.equal((await projects.get(alice.user, other.id)).name, name)
    })
    await t.test('stale admin sessions require fresh password proof specific to that session', async () => {
      const other = await request('/api/account/sign-in', { method: 'POST', body: { email: admin.email, password: 'correct-test-password-123' } })
      assert.equal(other.status, 200)
      await database.db.updateTable('session').set({ createdAt: database.authDate(new Date(Date.now() - 16 * 60_000)) }).where('userId', '=', admin.id).execute()
      const tier = (cookie: string) => request('/api/account/users/' + bob.user.id + '/tier', { method: 'POST', cookie, body: { tier: 'premium' } })
      assert.equal((await tier(adminCookie)).status, 428)
      assert.equal((await accounts.credits.summary(bob.user.id)).tier, 'standard')
      const confirm = (password: string) => request('/api/account/reauthenticate', { method: 'POST', cookie: adminCookie, body: { password } })
      assert.equal((await confirm('wrong-password')).status, 403)
      assert.equal((await tier(adminCookie)).status, 428)
      assert.equal((await confirm('correct-test-password-123')).status, 200)
      assert.equal((await tier(adminCookie)).status, 200)
      assert.equal((await tier(other.cookie)).status, 428)
      const requestId = randomUUID()
      const grant = () => request('/api/account/users/' + bob.user.id + '/credits', { method: 'POST', cookie: adminCookie,
        body: { requestId, reason: 'sensitive credit memo', amount: 1 } })
      assert.equal((await grant()).status, 200)
      assert.equal((await grant()).status, 200)
      const grants = await database.db.selectFrom('t3_security_event').select('id').where('action', '=', 'credits.grant')
        .where('result', '=', 'success').where('targetId', '=', bob.user.id).execute()
      assert.equal(grants.length, 1)
    })
    await t.test('suspend and revoke immediately invalidate existing cookies', async () => {
      assert.equal((await request(`/api/account/users/${alice.user.id}/revoke-sessions`, { method: 'POST', cookie: adminCookie, body: {} })).status, 200)
      assert.equal((await request('/api/me', { cookie: alice.cookie })).status, 401)
      assert.equal((await request(`/api/account/users/${bob.user.id}/suspend`, { method: 'POST', cookie: adminCookie, body: { suspended: true } })).status, 200)
      assert.equal((await request('/api/me', { cookie: bob.cookie })).status, 401)
      assert.equal((await request('/api/account/sign-in', { method: 'POST', body: { email: bob.user.email, password: 'correct-test-password-123' } })).status, 401)
      assert.equal((await request(`/api/account/users/${admin.id}/suspend`, { method: 'POST', cookie: adminCookie, body: { suspended: true } })).status, 403)
      await request(`/api/account/users/${bob.user.id}/suspend`, { method: 'POST', cookie: adminCookie, body: { suspended: false } })
      const login = await request('/api/account/sign-in', { method: 'POST', body: { email: bob.user.email, password: 'correct-test-password-123' } })
      assert.equal(login.status, 200)
      await request('/api/account/sign-out', { method: 'POST', cookie: login.cookie, body: {} })
      assert.equal((await request('/api/me', { cookie: login.cookie })).status, 401)
    })
    await t.test('email login attempts are rate limited', async t => {
      // Keep real HTTP/authentication requests inside one deterministic bucket;
      // this subtest's mock automatically restores Date.now during cleanup.
      let now = Date.UTC(2026, 0, 1, 12, 0, 59, 999)
      t.mock.method(Date, 'now', () => now)
      async function attempts() {
        const statuses: number[] = []
        for (let attempt = 0; attempt < 6; attempt++) statuses.push((await request('/api/account/sign-in', { method: 'POST', body: { email: 'unknown@example.test', password: 'wrong-password' } })).status)
        return statuses
      }
      assert.deepEqual(await attempts(), [401, 401, 401, 401, 401, 429])
      now += 1 // Crossing the minute boundary grants a fresh five-attempt bucket.
      assert.deepEqual(await attempts(), [401, 401, 401, 401, 401, 429])
    })
    await t.test('only admins can page through redacted events and filter outcomes', async () => {
      const path = '/api/account/security-events'
      assert.equal((await request(path)).status, 401)
      const aliceLogin = await request('/api/account/sign-in', { method: 'POST', body: { email: alice.user.email, password: 'correct-test-password-123' } })
      assert.equal((await request(path, { cookie: aliceLogin.cookie })).status, 403)
      assert.equal((await request(path + '?before=invalid', { cookie: adminCookie })).status, 400)
      const fetchPage = async (suffix = '') => {
        const page = await request(path + suffix, { cookie: adminCookie })
        assert.equal(page.status, 200)
        return page.body as unknown as { events: SecurityEventRow[]; before: string | null; retentionDays: number }
      }
      const firstPage = await fetchPage()
      assert.equal(firstPage.events.length, 40)
      assert.equal(firstPage.retentionDays, 90)
      assert.ok(firstPage.before)
      const secondPage = await fetchPage('?before=' + encodeURIComponent(firstPage.before))
      assert.ok(secondPage.events.length && secondPage.events.every(row => firstPage.events.every(prior => prior.id !== row.id)))
      const denied = await fetchPage('?result=denied')
      assert.ok(denied.events.every(row => row.result === 'denied'))
      assert.ok(denied.events.some(row => row.action === 'events.read' && row.actorId === alice.user.id))
      assert.equal((await request('/api/account/users', { cookie: adminCookie })).status, 200)
      const all = await database.db.selectFrom('t3_security_event').selectAll().execute()
      for (const action of ['events.read', 'users.read']) {
        assert.ok(all.some(row => row.action === action && row.actorId === admin.id && row.result === 'success'))
      }
      for (const action of ['sign-in', 'sign-out', 'account.suspend', 'account.restore', 'invite.accept', 'credits.grant', 'member.grant', 'member.revoke', 'project.archive', 'project.delete', 'sessions.revoke', 'email.confirm']) {
        assert.ok(all.some(row => row.action === action && row.result === 'success'), action)
      }
      assert.ok(all.some(row => row.action === 'member.grant' && row.actorId === alice.user.id && row.targetId === bob.user.id && row.canDuplicate === 1 && row.canViewBudget === 0))
      for (const secret of ['@example.test', 'wrong-password', 'sensitive credit memo', 'Local store', 'Private notes', '127.0.0.1', bob.token, ...mailbox.values()]) {
        assert.ok(!JSON.stringify(all).includes(secret))
      }
      await database.db.updateTable('t3_security_event').set({ createdAt: new Date(0).toISOString() }).where('id', '=', all[0].id).execute()
      // Delivery failures retain only a cooldown marker until the row expires.
      await database.db.updateTable('t3_email_verification').set({ expiresAt: new Date(0).toISOString() }).where('codeHash', '=', '').execute()
      await database.db.updateTable('t3_invitation').set({ expiresAt: new Date(0).toISOString() }).where('role', '=', 'admin').execute()
      await pruneAccountData(database)
      assert.equal((await database.db.selectFrom('t3_bootstrap').selectAll().execute()).length, 0)
      await assert.rejects(accounts.createBootstrapInvitation('another@example.test'), /bootstrap/)
      assert.equal((await database.db.selectFrom('t3_security_event').select('id').execute()).length, all.length - 1)
      assert.equal((await database.db.selectFrom('t3_email_verification').selectAll().execute()).length, 0)
    })
    await t.test('operator recovery is one-use, expires and revokes all sessions', async () => {
      const recovery = await accounts.createRecovery('admin@example.test')
      assert.equal((await request('/api/account/reset-password', { method: 'POST', body: { token: recovery.token, password: 'replacement-password-456' } })).status, 200)
      assert.equal((await request('/api/me', { cookie: adminCookie })).status, 401)
      assert.equal((await database.db.selectFrom('t3_recent_auth').selectAll().execute()).length, 0)
      assert.ok(await database.db.selectFrom('t3_security_event').select('id').where('action', '=', 'recovery.reset').where('targetId', '=', admin.id).executeTakeFirst())
      assert.equal((await request('/api/account/reset-password', { method: 'POST', body: { token: recovery.token, password: 'replacement-password-789' } })).status, 400)
      assert.equal((await request('/api/account/sign-in', { method: 'POST', body: { email: admin.email, password: 'correct-test-password-123' } })).status, 401)
      assert.equal((await request('/api/account/sign-in', { method: 'POST', body: { email: admin.email, password: 'replacement-password-456' } })).status, 200)
      const expired = await accounts.createRecovery('admin@example.test')
      await database.db.updateTable('t3_recovery').set({ expiresAt: '2000-01-01T00:00:00.000Z' }).execute()
      assert.equal((await request('/api/account/reset-password', { method: 'POST', body: { token: expired.token, password: 'replacement-password-789' } })).status, 400)
    })
  })
}
