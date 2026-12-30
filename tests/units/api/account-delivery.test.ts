import assert from 'node:assert/strict'
import { lstat, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { pruneAccountDeliveries, writeAccountDelivery } from '../../../apps/api/src/account-delivery.ts'

test('operator delivery files are private, expire by purpose and never follow existing links', async t => {
  const directory = await mkdtemp(join(tmpdir(), 't3-delivery-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const unrelated = join(directory, 'verification-personal.txt')
  await writeFile(unrelated, 'keep')
  await symlink(unrelated, join(directory, 'recovery-link.txt'))
  const recovery = await writeAccountDelivery(directory, 'recovery', 'test recovery')
  const bootstrap = await writeAccountDelivery(directory, 'bootstrap', 'test bootstrap')
  const code = await writeAccountDelivery(directory, 'verification', 'test code')
  const second = await writeAccountDelivery(directory, 'verification', 'test second code')
  assert.notEqual(code, second)
  const linkName = 'verification-00000000-0000-4000-8000-000000000000.txt'
  await symlink(unrelated, join(directory, linkName))
  for (const file of [bootstrap, recovery, code, second]) {
    const details = await lstat(file)
    assert.equal(details.isFile(), true)
    assert.equal(details.mode & 0o777, 0o600)
  }
  await pruneAccountDeliveries(directory)
  assert.equal((await readdir(directory)).length, 6)
  await pruneAccountDeliveries(directory, Date.now() + 16 * 60_000)
  assert.deepEqual((await readdir(directory)).sort(), ['bootstrap-link.txt', linkName, 'verification-personal.txt'])
  await pruneAccountDeliveries(directory, Date.now() + 25 * 60 * 60_000)
  assert.deepEqual((await readdir(directory)).sort(), [linkName, 'verification-personal.txt'])
  assert.equal(await readFile(unrelated, 'utf8'), 'keep')
})
