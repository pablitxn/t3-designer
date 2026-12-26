import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { AccountError, createAccounts, type User } from '../../../apps/api/src/accounts.ts'
import { openAppDatabase } from '../../../apps/api/src/app-database.ts'
import { createProjects } from '../../../apps/api/src/projects.ts'

test('the explicit apartment template is private, revisioned and limited to shipped models', async t => {
  const database = openAppDatabase()
  t.after(() => database.close())
  const accounts = await createAccounts({ database, baseURL: 'http://localhost:5173', secret: randomUUID() + randomUUID() })
  const addUser = async (): Promise<User> => {
    const id = randomUUID(), user: User = { id, email: `${id}@example.test`, name: 'Project owner', role: 'user' }
    await database.db.insertInto('user').values({ ...user, image: null, emailVerified: database.bool(false), suspended: database.bool(false), createdAt: database.authDate(), updatedAt: database.authDate() }).execute()
    return user
  }
  const projects = await createProjects({ database, accounts })
  const owner = await addUser(), stranger = await addUser()
  const rejects = (status: number) => (error: unknown) => error instanceof AccountError && error.status === status
  const blank = await projects.create(owner, { name: 'Empty' })
  const example = await projects.create(owner, { name: 'Furnished', template: 't3' })
  assert.notEqual(blank.id, example.id)
  assert.equal(blank.scene, null)
  assert.ok(blank.foundations)
  assert.equal(example.foundations, null)
  assert.equal(example.scene?.project.id, example.id)
  assert.equal(example.scene?.apartment.id, 't3-template')
  assert.deepEqual(await projects.list(stranger), [])
  await assert.rejects(projects.get(stranger, example.id), rejects(404))
  await assert.rejects(projects.save(stranger, example.id, { revision: 1, notes: 'Denied' }), rejects(404))
  const scene = structuredClone(example.scene!)
  const asset = { ...scene.assets[0], id: 'klippan-v2', url: '/demo-assets/klippan-v2/model.glb', repoPath: 'apps/web/public/demo-assets/klippan-v2/model.glb' }
  scene.assets.push(asset)
  await assert.rejects(projects.save(owner, blank.id, { revision: 1, scene }), rejects(400))
  const saved = await projects.save(owner, example.id, { revision: 1, scene, notes: 'Private' })
  assert.equal(saved.revision, 2)
  assert.deepEqual((await projects.get(owner, example.id)).scene?.assets.at(-1), asset)
  await assert.rejects(projects.save(owner, example.id, { revision: 1, notes: 'Stale' }), rejects(409))
  asset.id = 'absent-v99'
  asset.url = '/demo-assets/absent-v99/model.glb'
  asset.repoPath = 'apps/web/public' + asset.url
  await assert.rejects(projects.save(owner, example.id, { revision: 2, scene }), rejects(400))
  asset.id = 'klippan-v2'
  asset.url = '/demo-assets/klippan-v2/model.glb'
  await assert.rejects(projects.save(owner, example.id, { revision: 2, scene }), rejects(400))
  const other = await projects.create(stranger, { name: 'Another example', template: 't3' })
  assert.equal(other.notes, '')
  assert.ok(!other.scene!.assets.some(model => model.id === asset.id))
  assert.equal((await projects.get(owner, example.id)).notes, 'Private')
})
