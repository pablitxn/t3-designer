// Run from the repository root. Never accept a database URL or data directory
// from the caller. Everything copied or restored here is synthetic.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'
import { createAccounts } from '../../apps/api/src/accounts.ts'
import { openAppDatabase } from '../../apps/api/src/app-database.ts'
import { createProjects } from '../../apps/api/src/projects.ts'
import { ReferenceLibrary } from '../../apps/api/src/references.ts'
import { AssetStore } from '../../apps/api/src/store.ts'

const image = 'postgres:17-bookworm@sha256:b05ed042e6779f57c6a9b67eb475035c254a7ac8b6dfb1280491aa5bd83da3b8'
const password = randomBytes(32).toString('hex')
const secret = randomBytes(48).toString('hex')
const databaseName = 't3_security_test'
const docker = (args, options = {}) => execFileSync('docker', args, { timeout: 90_000, ...options })
const root = await mkdtemp(join(tmpdir(), 't3-recovery-'))
let cid

async function open(url, directory) {
  const database = openAppDatabase({ url })
  const store = new AssetStore(join(directory, 'library.sqlite'))
  const references = new ReferenceLibrary(directory)
  const close = async () => { store.close(); await database.close() }
  try {
    const accounts = await createAccounts({ database, baseURL: 'https://studio.example.test', secret, production: true })
    const projects = await createProjects({ database, accounts,
      validatePlanReference: async (_, project, id) => store.hasProjectReference(project, id) && !!await references.file(id) })
    return { database, accounts, projects, store, references, close }
  } catch (error) { await close(); throw error }
}

async function seed(url, directory) {
  const { database, accounts, projects, store, references, close } = await open(url, directory)
  try {
    const email = 'owner@example.test'
    const invitation = await accounts.createBootstrapInvitation(email)
    const owner = await accounts.acceptInvitation({ email, token: invitation.token, name: 'Owner', password: randomUUID() })
    const recipient = 'member@example.test'
    const invite = await accounts.createInvitation(recipient, owner.id)
    const member = await accounts.acceptInvitation({ email: recipient, token: invite.token, name: 'Member', password: randomUUID() })
    const project = await projects.create(owner, { name: 'Recovery fixture' })
    const bytes = await sharp({ create: { width: 7, height: 3, channels: 3, background: 'white' } })
      .withMetadata({ orientation: 6, exif: { IFD0: { Make: 'Fixture camera' } } }).png().toBuffer()
    const { id, name } = await references.upload({ name: 'plan.png', dataUrl: 'data:image/png;base64,' + bytes.toString('base64') })
    store.assignOwner('reference', id, owner.id)
    store.attachProjectReference(project.id, id)
    project.foundations.dwelling.levels[0].planReferences.push({ id, name })
    const saved = await projects.save(owner, project.id, { revision: project.revision, foundations: project.foundations,
      planning: { currency: 'EUR', limitCents: 50000, items: [] } })
    // Model an existing restricted membership. The API tests exercise new grants.
    await database.db.insertInto('t3_project_member').values({ projectId: project.id, userId: member.id, role: 'viewer',
      createdAt: new Date().toISOString(), canViewBudget: false, canDuplicate: false }).execute()
    const plan = await readFile((await references.file(id)).path)
    return { owner, member, saved, id, plan, balance: (await accounts.credits.summary(member.id)).balance }
  } finally { await close() }
}

async function verify(url, directory, { owner, member, saved, id, plan, balance }) {
  const { database, accounts, projects, store, references, close } = await open(url, directory)
  try {
    assert.deepEqual(await projects.get(owner, saved.id), saved)
    const shared = await projects.get(member, saved.id)
    assert.equal(shared.role, 'viewer')
    assert.equal(shared.canDuplicate, false)
    assert.equal(shared.planning, undefined)
    assert.equal(shared.foundations.dwelling.levels[0].planReferences[0].id, id)
    assert.equal(store.owner('reference', id), owner.id)
    assert.ok(store.hasProjectReference(saved.id, id))
    const restored = await readFile((await references.file(id)).path)
    assert.ok(restored.equals(plan))
    const metadata = await sharp(restored).metadata()
    assert.deepEqual([metadata.width, metadata.height, metadata.exif], [3, 7, undefined])
    assert.equal((await accounts.credits.summary(member.id)).balance, balance)
    await database.db.selectFrom('t3_security_event').select('id').where('action', '=', 'invite.accept')
      .where('actorId', '=', member.id).executeTakeFirstOrThrow()
    await database.db.deleteFrom('t3_project_member').where('projectId', '=', saved.id).where('userId', '=', member.id).execute()
    await assert.rejects(projects.get(member, saved.id), error => error.status === 404 || error.status === 403)
  } finally { await close() }
}

try {
  cid = docker(['run', '--detach', '--rm', '--memory=768m', '--cpus=2', '--security-opt=no-new-privileges',
    '--tmpfs', '/var/lib/postgresql/data:rw,nosuid,nodev,size=384m', '--publish', '127.0.0.1::5432',
    '--env', 'POSTGRES_PASSWORD', '--env', 'POSTGRES_DB=' + databaseName, image],
  { env: { ...process.env, POSTGRES_PASSWORD: password }, timeout: 300_000 }).toString().trim()
  const port = /^127\.0\.0\.1:(\d+)$/.exec(docker(['port', cid, '5432/tcp']).toString().trim())?.[1]
  assert.ok(port)
  for (let attempt = 0; ; attempt++) {
    try { docker(['exec', cid, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'postgres', '-d', databaseName]); break }
    catch (error) { if (attempt === 60) throw error; await delay(500) }
  }
  const base = 'postgresql://postgres:' + password + '@127.0.0.1:' + port + '/'
  const url = base + databaseName
  const suites = ['accounts-projects', 'billing', 'credit-invitations', 'credits', 'foundation-agent', 'project-generations']
  execFileSync(process.execPath, ['--test', '--test-concurrency=2', ...suites.map(name => 'tests/integration/api/' + name + '.test.ts')],
    { stdio: 'inherit', env: { ...process.env, TEST_DATABASE_URL: url } })

  // Stop all writers before taking a coordinated copy. Use a second database
  // and a different library path so a reference to the original cannot pass.
  const source = join(root, 'source'), recovered = join(root, 'recovered')
  await mkdir(source, { mode: 0o700 })
  const expected = await seed(url, source)
  const dump = docker(['exec', cid, 'pg_dump', '-U', 'postgres', '--format=custom', databaseName], { maxBuffer: 8 * 1024 * 1024 })
  await cp(source, recovered, { recursive: true, errorOnExist: true, force: false })
  await rm(source, { recursive: true })
  docker(['exec', cid, 'createdb', '-U', 'postgres', 'restored_test'])
  docker(['exec', '-i', cid, 'pg_restore', '-U', 'postgres', '--exit-on-error', '--single-transaction', '-d', 'restored_test'], { input: dump })
  await verify(base + 'restored_test', recovered, expected)
  console.log('Recovery passed with PostgreSQL, SQLite, private plan, permissions, revocation, credits and activity.')
} finally {
  try { if (cid) docker(['stop', '--time=5', cid]) }
  finally { await rm(root, { force: true, recursive: true }) }
}
