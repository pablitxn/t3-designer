import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { consumers, demoDigest, fingerprints, groups, imageTargets } from '../../../scripts/ci/impact.ts'
import { releaseLanes } from '../../../scripts/ci/local.ts'
import { lifetime } from '../../../scripts/ci/local-proof.ts'
import { finishReport, requiredGroups, validateReport } from '../../../scripts/ci/release-cache.ts'

const sha = 'a'.repeat(40), next = 'b'.repeat(40)
const digest = '1'.repeat(64), id = 'sha256:' + digest
const at = 1_800_000_000
const file = (path: string, value = sha, mode = '100644') => mode + ' blob ' + value + '\t' + path + '\0'
const keys = (tree: string) => fingerprints(tree, 'mac', 'rules')
const images = Object.fromEntries(imageTargets.map(name => [name, { revision: sha, id, config: id }]))
const base = finishReport(sha, keys(''), new Set(groups), undefined, images, digest, at)
const names = (paths: string[]) => requiredGroups(keys(paths.map(path => file(path)).join('')), base, at)
const plan = (required: Set<string>) => {
  const { prepare, validate } = releaseLanes('/example', 2, 2, required)
  return [...prepare.flat(), ...validate.flat()]
}

test('documentation runs the publication checks without installing or rebuilding anything', () => {
  const changes = names(['README.md', 'AGENTS.md', 'specs/SPEC-0009-measured-home/tasks.md', 'docs/workflows/local-validation.md'])
  assert.deepEqual([...changes], [])
  const tasks = plan(changes)
  assert.deepEqual(tasks.map(t => t.name), ['audit:history', 'audit:english', 'test:links'])
  assert.deepEqual(tasks[0].command, ['node', 'scripts/audit/audit_public_history.mjs'])
  assert.deepEqual(tasks[1].command, ['node', 'scripts/audit/audit_english.mjs'])
  assert.deepEqual(tasks.at(-1)?.command, ['node', '--test', 'tests/integration/scripts/documentation.test.ts'])
})

test('a kitchen form runs the measured editor and walkthrough against a full preview', () => {
  const tasks = plan(names(['apps/web/src/private/survey/KitchenPlan.tsx']))
  assert.deepEqual(tasks.map(t => t.name).sort(), [
    'audit:english', 'audit:history', 'check', 'build-full', 'audit:full', 'fast', 'image-full',
  ].sort())
  const fast = tasks.find(t => t.name === 'fast')!
  const matcher = new RegExp(fast.command.at(-1)!)
  for (const spec of ['editor', 'walkthrough', 'home-session']) assert.match('/web/' + spec + '.spec.ts', matcher)
  for (const spec of ['shared-editor', 'settings', 'account-credits']) assert.doesNotMatch('/web/' + spec + '.spec.ts', matcher)
})

test('a focused form waits for its preview and overlaps the selected files, checks and image', () => {
  const required = names(['apps/web/src/private/survey/KitchenPlan.tsx'])
  const { preview, prepare, validate } = releaseLanes('/example', 2, 2, required, 3)
  assert.deepEqual(preview.flat().map(task => task.name), ['build-full'])
  assert.deepEqual(prepare.map(lane => lane[0].name).sort(), ['audit:full', 'audit:history', 'check', 'fast', 'image-full'])
  assert.ok(prepare[0][0].command.includes('--workers=4'))
  assert.deepEqual(validate, [])
  assert.deepEqual(releaseLanes('/example', 2, 2, required, 2).preview, [])
  for (const other of ['fast', 'fast/account-usage', 'test:postgres', 'owner-webgl']) {
    assert.deepEqual(releaseLanes('/example', 2, 2, new Set([...required, other]), 3).preview, [])
  }
})

test('measurements used outside the form also exercise the editor and studio', () => {
  for (const file of ['copy.ts', 'measurements.ts', 'model.ts', 'furnish.ts']) {
    const required = names(['apps/web/src/private/survey/' + file])
    for (const name of ['fast/editor', 'editor', 'viewer', 'owner-webgl']) assert.ok(required.has(name), name)
  }
})

test('shared kitchen schema and rendered visits invalidate storage, API and graphics', () => {
  const required = names(['packages/scene-schema/src/survey.ts', 'apps/web/src/components/visit/kitchen.ts',
    'tests/integration/web/walkthrough-fixtures.test.ts'])
  for (const name of ['check', 'image-full', 'image-demo', 'image-api', 'test:postgres', 'owner-webgl',
    'anonymous-webgl', 'editor', 'viewer', 'fast/editor', 'fast/walkthrough']) assert.ok(required.has(name), name)
  assert.ok(!required.has('admin') && !required.has('analytics'))
  assert.ok(plan(required).some(task => task.name === 'build-webgl'))
})

test('edits to a single browser test select its original server, filters and projects', () => {
  const viewer = plan(names(['tests/e2e/web/project-viewer.spec.ts']))
  assert.deepEqual(viewer.map(t => t.name).sort(), ['audit:english', 'audit:history', 'build-webgl', 'check', 'viewer'])
  const settings = plan(names(['tests/e2e/web/settings.spec.ts']))
  assert.equal(settings.at(-1)?.name, 'fast')
  assert.equal(settings.at(-1)?.command.at(-1), '/(settings)[.]spec[.]ts$')
  assert.ok(settings.at(-1)?.command.includes('--grep-invert'))
  const mixed = names(['tests/e2e/web/analytics.spec.ts', 'tests/e2e/web/workspace-loading.spec.ts'])
  assert.deepEqual([...mixed].sort(), ['analytics', 'check', 'modules'])
})

test('API and runtime-only changes do not rebuild unrelated images', () => {
  const api = names(['apps/api/src/projects.ts'])
  assert.ok(api.has('image-api') && api.has('test:postgres') && api.has('viewer'))
  assert.ok(!api.has('image-demo') && !api.has('image-full') && !api.has('demo'))
  assert.deepEqual([...names(['Dockerfile.api'])].sort(), ['check', 'image-api'])
  assert.deepEqual([...names(['docker/nginx.conf'])].sort(), ['check', 'image-demo', 'image-full'])
})

test('local Docker COPY sources invalidate every image that packages them', () => {
  for (const [file, targets] of [['Dockerfile', ['image-demo', 'image-full']], ['Dockerfile.api', ['image-api']]] as const) {
    const source = readFileSync(new URL('../../../' + file, import.meta.url), 'utf8')
    const instructions = source.split('\n').filter(line => /^COPY (?!--from=)/.test(line))
    assert.ok(instructions.length)
    for (const line of instructions) {
      for (const path of line.trim().split(/\s+/).slice(1, -1)) {
        // Directory copies also cover their children in the build context.
        const input = path.endsWith('/') ? path + 'example.ts' : path
        for (const target of targets) assert.ok(names([input]).has(target), file + ' ' + path + ' must invalidate ' + target)
      }
    }
  }
})

test('cross-workspace test data invalidates the corresponding Turbo test tasks', () => {
  const turbo = JSON.parse(readFileSync(new URL('../../../turbo.json', import.meta.url), 'utf8'))
  const assets = 'apps/web/public/demo-assets/catalog.json'
  for (const name of ['test:postgres', 'image-api', 'image-demo', 'image-full', 'check']) assert.ok(names([assets]).has(name))
  const inputs = (workspace: string) => turbo.tasks['@t3-designer/' + workspace + '#test'].inputs as string[]
  assert.ok(inputs('api').includes('$TURBO_ROOT$/' + assets))
  for (const workspace of ['api', 'web']) assert.ok(inputs(workspace).includes('$TURBO_ROOT$/scripts/blender/fixtures/**'))
})

test('large release runs separate UI and WebGL servers without changing coverage or workers', () => {
  const serial = releaseLanes('/example', 2, 3, new Set(groups), 3).validate
  const split = releaseLanes('/example', 2, 3, new Set(groups), 4).validate
  assert.deepEqual(split.flat().map(t => t.name).sort(), serial.flat().map(t => t.name).sort())
  for (const task of split.flat()) {
    const original = serial.flat().find(other => other.name === task.name)!
    assert.deepEqual(task.command, original.command)
    if (!['anonymous-webgl', 'owner-webgl'].includes(task.name)) assert.deepEqual(task.env, original.env)
  }
  const software = split.find(lane => lane.some(task => task.name === 'owner-webgl'))!
  assert.deepEqual(software.map(task => task.name), ['anonymous-webgl', 'owner-webgl'])
  const renderer = (name: string) => software.find(task => task.name === name)!.env
  assert.equal(renderer('owner-webgl')?.T3_QA_DIRECTORY, 'artifacts/owner-qa/software-webgl')
  assert.equal(renderer('owner-webgl')?.T3_QA_WEBGL, 'true')
  assert.equal(renderer('anonymous-webgl')?.T3_ANONYMOUS_WEBGL, '1')
  const ports = [renderer('owner-webgl')?.T3_QA_WEB_PORT, renderer('owner-webgl')?.T3_QA_API_PORT,
    renderer('anonymous-webgl')?.T3_ANONYMOUS_WEB_PORT, renderer('anonymous-webgl')?.T3_ANONYMOUS_API_PORT]
  assert.equal(new Set(ports).size, 4)
  assert.ok(ports.every(port => port && !['4189', '4190', '8790', '8798'].includes(port)))
})

test('unknown paths, runner edits, shared dependencies and special file modes are conservative', () => {
  for (const path of ['.gitlab-ci.yml', 'package.json', 'pnpm-lock.yaml', 'scripts/ci/local.ts',
    'scripts/ci/impact.ts', 'apps/web/vite.config.ts', 'packages/scene-model/src/index.ts', 'future/file']) {
    assert.equal(names([path]).size, groups.length, path)
  }
  assert.equal(requiredGroups(keys(file('README.md', sha, '120000')), base, at).size, groups.length)
  assert.equal(requiredGroups(fingerprints('', 'another runtime', 'rules'), base, at).size, groups.length)
  assert.deepEqual([...requiredGroups(fingerprints('', 'mac', 'changed'), base, at)].sort(), ['audit:full', 'check'])
  assert.equal(requiredGroups(keys('')).size, groups.length)
  assert.equal(new Set(groups).size, groups.length)
})

test('removals, mode changes, renames and edits invalidate all previous and new consumers', () => {
  const path = 'tests/e2e/web/project-viewer.spec.ts'
  const original = keys(file(path))
  for (const tree of ['', file(path, next), file(path, sha, '100755'), file('tests/e2e/web/shared-editor.spec.ts')]) {
    const current = keys(tree)
    for (const name of consumers(path)) assert.notEqual(current[name], original[name])
  }
  assert.notEqual(keys(file('tests/e2e/web/shared-editor.spec.ts')).editor, original.editor)
})

test('every release group has an executable task and any dependent preview', () => {
  for (const group of groups) {
    const tasks = plan(new Set([group]))
    const name = group.startsWith('fast/') ? 'fast' : group
    const task = tasks.find(t => t.name === name)
    assert.ok(task, group)
    if (task.env?.T3_CI_PREBUILT === 'true') assert.ok(tasks.some(t => t.name.startsWith('build-')), group)
  }
})

test('reusing a result preserves its age, original SHA and exact image identity', () => {
  const previous = structuredClone(base)
  previous.checks.viewer.checkedAt = at - 90
  const report = finishReport(next, keys(''), new Set(), previous, {}, digest, at + 10)
  assert.equal(report.sha, next)
  assert.deepEqual(report.images, previous.images)
  assert.deepEqual(report.checks.viewer, previous.checks.viewer)
  assert.deepEqual([...requiredGroups(keys(''), report, at + lifetime - 60)], ['viewer'])
  assert.throws(() => finishReport(next, keys(''), new Set(), report, {}, digest, at + lifetime))
  assert.throws(() => finishReport(next, keys(file('Dockerfile')), new Set(), report, {}, digest, at + 20))
  assert.throws(() => finishReport(next, keys(''), new Set(['image-api']), report, {}, digest, at + 20))
})

test('reports fail closed on missing groups, old formats, future results and mismatched image data', () => {
  for (const mutate of [
    (r: typeof base) => { delete r.checks.editor },
    (r: typeof base) => { r.checks.viewer.checkedAt++ },
    (r: typeof base) => { r.images.demo.revision = next },
    (r: typeof base) => { r.images.api.id = '' },
    (r: typeof base) => { r.demoDigest = '' },
  ]) {
    const report = structuredClone(base)
    mutate(report)
    assert.throws(() => validateReport(report, at))
  }
  assert.throws(() => validateReport({ ...base, version: 1 } as unknown as typeof base, at))
})

test('the public output digest covers names and bytes independently of timestamps', () => {
  const directory = mkdtempSync(join(tmpdir(), 't3-demo-test-'))
  try {
    assert.throws(() => demoDigest(directory))
    writeFileSync(join(directory, 'index.html'), 'example')
    writeFileSync(join(directory, 'a.js'), 'first')
    const original = demoDigest(directory)
    writeFileSync(join(directory, 'a.js'), 'first')
    assert.equal(demoDigest(directory), original)
    renameSync(join(directory, 'a.js'), join(directory, 'b.js'))
    assert.notEqual(demoDigest(directory), original)
    const renamed = demoDigest(directory)
    writeFileSync(join(directory, 'b.js'), 'second')
    assert.notEqual(demoDigest(directory), renamed)
  } finally { rmSync(directory, { recursive: true, force: true }) }
})
