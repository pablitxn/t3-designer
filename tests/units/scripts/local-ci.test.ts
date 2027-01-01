import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { browserLanes, cleanEnvironment, runLanes, runTask, type Task } from '../../../scripts/ci/browser.ts'
import { approvedKey, assertProof, proofMessage, proofTag, sha256 } from '../../../scripts/ci/local-proof.ts'
import { releaseLanes } from '../../../scripts/ci/local.ts'
import { updatePlan } from '../../../scripts/ci/sync.ts'

const sha = 'a'.repeat(40)
const now = 1_800_000_000
const status = '[GNUPG:] VALIDSIG ' + 'A'.repeat(40) + ' 2027-01-01 ' + now + ' 0 4 0 22 8 00'
const tag = 'object ' + sha + '\ntype commit\ntag ' + proofTag(sha) + '\ntagger Example <ci@example.test> 1800000000 +0000\n\n'
  + proofMessage(sha, 'private report') + '\n-----BEGIN PGP SIGNATURE-----\n'
test('a verified signature must bind the full check set, tag name, revision and freshness', () => {
  // The verifier runs Git before parsing its status. These strings only exercise the parser.
  assert.equal(assertProof(tag, sha, status, now + 30), sha256('private report'))
  for (const bad of [tag.replace('type commit', 'type tag'), tag.replace('local-ci/', 'test/'),
    tag.replace(' postgres', ''), tag.replace('commit ' + sha, 'commit ' + 'b'.repeat(40)),
    tag.replace('object ' + sha, 'object ' + 'b'.repeat(40))]) {
    assert.throws(() => assertProof(bad, sha, status, now))
  }
  assert.throws(() => assertProof(tag, sha, status, now + 86401))
  assert.throws(() => assertProof(tag, sha, status, now - 1))
  assert.throws(() => assertProof(tag, sha.slice(0, 7), status, now))
  for (const invalid of ['', 'GOODSIG', status + '\n' + status, status + '\n[GNUPG:] REVKEYSIG', status + '\n[GNUPG:] EXPKEYSIG']) {
    assert.throws(() => assertProof(tag, sha, invalid, now))
  }
})

test('the local plan covers all browser groups and all three image checks', () => {
  const { prepare, validate } = releaseLanes('/example', 2)
  const tasks = [...prepare.flat(), ...validate.flat()]
  assert.deepEqual(tasks.map(t => t.name).sort(), [
    'audit:dependencies', 'audit:history', 'audit:english', 'check', 'test:postgres', 'audit:full', 'build-full', 'build-webgl',
    'fast', 'asset-visit', 'modules', 'analytics', 'accounts', 'demo', 'anonymous-webgl',
    'anonymous-chromium-touch-320', 'anonymous-chromium-touch-430', 'anonymous-chromium-desktop',
    'owner-chromium-touch-360', 'owner-chromium-touch-430', 'owner-chromium-desktop', 'owner-webgl',
    'admin', 'editor', 'viewer', 'image-demo', 'image-full', 'image-api',
  ].sort())
  const byName = (name: string) => tasks.find(t => t.name === name)!
  for (const task of tasks) assert.equal(task.command.includes('--max-failures=1'), task.command[0].endsWith('/playwright'))
  assert.match(byName('fast').command.join(' '), /--grep-invert @webgl\|workspace-loading/)
  assert.equal(byName('modules').env?.T3_CI_PREBUILT, 'false')
  assert.equal(byName('demo').env?.NODE_ENV, undefined)
  assert.equal(byName('analytics').env?.NODE_ENV, undefined)
  assert.equal(byName('viewer').env?.NODE_ENV, 'development')
  assert.equal(byName('asset-visit').env?.T3_CI_PREBUILT, 'true')
  assert.equal(byName('owner-webgl').env?.T3_QA_WEBGL, 'true')
  assert.equal(byName('anonymous-webgl').env?.T3_ANONYMOUS_WEBGL, '1')
  for (const project of ['chromium-touch-320', 'chromium-touch-430', 'chromium-desktop']) {
    const guest = byName('anonymous-' + project)
    assert.deepEqual(guest.command.slice(-2), ['--project', project])
    assert.equal(guest.env?.T3_ANONYMOUS_RUN_DIR, join('/example', guest.name))
  }
  for (const profile of ['360', '430', 'desktop']) {
    const owner = tasks.find(t => t.name.startsWith('owner-') && t.name.endsWith(profile))!
    assert.equal(owner.env?.T3_QA_OWNER_PROFILE, profile)
    assert.ok(owner.command.includes(owner.name.slice(6)))
  }
  assert.deepEqual(byName('editor').command.filter(v => v.startsWith('chromium-')),
    ['chromium-mobile-narrow', 'chromium-mobile-wide', 'chromium-desktop'])
  for (const target of ['demo', 'full', 'api']) {
    assert.deepEqual(byName('image-' + target).command, ['sh', 'scripts/ci/check-runtime.sh', target])
  }
})

test('browser jobs have independent output paths and never contend for an owner or guest port', () => {
  const lanes = browserLanes('/test-output', 2)
  const ownerLanes = lanes.filter(lane => lane.some(t => t.name.startsWith('owner-')))
  assert.equal(ownerLanes.length, 1)
  assert.equal(lanes.filter(lane => lane.some(t => t.name.startsWith('anonymous'))).length, 1)
  for (const task of lanes.flat().filter(t => t.command.includes('test'))) {
    assert.ok(task.command.includes('--output=' + join('/test-output', task.name, 'browser')))
  }
  for (const key of ['T3_DATABASE_URL', 'OPENAI_API_KEY', 'T3_AUTH_SECRET', 'T3_QA_REGRESSIONS', 'T3_QA_WEBKIT', 'T3_COLLABORATION_METAL', 'GITLAB_CI', 'NODE_OPTIONS']) {
    assert.equal(key in cleanEnvironment(), false)
  }
})

test('only independent collaboration fixtures use a third worker after the graphics probe', () => {
  const tasks = releaseLanes('/example', 2, 3).validate.flat()
  assert.deepEqual(tasks.filter(t => t.command.includes('--workers=3')).map(t => t.name), ['editor', 'viewer'])
  for (const name of ['owner-webgl', 'anonymous-webgl', 'asset-visit']) {
    assert.ok(tasks.find(task => task.name === name)?.command.includes('--workers=1'))
  }
})

test('a failed local task blocks new work and drains the other running group before returning', async () => {
  const task = (name: string): Task => ({ name, command: [] })
  const events: string[] = []
  const lanes = [[task('fail'), task('unreachable')], [task('other'), task('also unreachable')], [task('pending')]]
  await assert.rejects(runLanes(lanes, 2, async ({ name }) => {
    events.push(name)
    if (name === 'fail') throw new Error('test failure')
    await new Promise(resolve => setImmediate(resolve))
    events.push('drained')
  }), /test failure/)
  assert.deepEqual(events, ['fail', 'other', 'drained'])
  await assert.rejects(runLanes(lanes, 0, async () => {}), /positive worker/)
})

test('cancellation waits for a running child to exit and prevents subsequent launches', async () => {
  const dir = mkdtempSync(join(tmpdir(), 't3-stop-'))
  const stop = new AbortController()
  const job = { name: 'child', command: [process.execPath, '-e', 'setTimeout(() => process.exit(1), 15000)'] }
  try {
    const running = runTask(job, dir, {}, stop.signal)
    stop.abort(new Error('another check failed'))
    await assert.rejects(running, /another check failed/)
    await assert.rejects(runTask(job, dir, {}, stop.signal), /another check failed/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('a pipeline variable cannot select a new validation key', () => {
  const key = '-----BEGIN PGP PUBLIC KEY BLOCK-----\nexample\n-----END PGP PUBLIC KEY BLOCK-----'
  const pin = sha256(key)
  assert.equal(approvedKey(key.replaceAll('\n', '\r\n') + '\n', '# pin\n' + pin + '\n'), key)
  for (const list of ['', '# ' + pin, '0'.repeat(64)]) assert.throws(() => approvedKey(key, list))
  assert.throws(() => approvedKey(key.replace('example', 'another'), pin))
  const privateInput = key.replaceAll('PUBLIC', 'PRIVATE')
  assert.throws(() => approvedKey(privateInput, sha256(privateInput)))
})

test('sync requires a fast-forward and the exact same receipt on both remotes', () => {
  const previous = 'b'.repeat(40)
  const tag = 'c'.repeat(40)
  const current = sha + '\trefs/heads/main\n'
  const proof = tag + '\trefs/tags/' + proofTag(sha) + '\n'
  assert.deepEqual(updatePlan(current + proof, sha, tag, () => false), { tip: sha, ready: true })
  assert.equal(updatePlan(current, sha, tag, () => false).ready, false)
  const older = previous + '\trefs/heads/main\n'
  assert.equal(updatePlan(older, sha, tag, tip => tip === previous).ready, false)
  assert.throws(() => updatePlan(older, sha, tag, () => false), /moved/)
  assert.throws(() => updatePlan(current + proof, sha, previous, () => true), /Conflicting/)
  assert.throws(() => updatePlan(proof, sha, tag, () => true), /missing/)
})
