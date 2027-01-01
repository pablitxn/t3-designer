import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir, totalmem } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { browserCapacity, browserLanes, cleanEnvironment, collaborationCapacity, evidenceDirectory, fullBuild, runLanes, runTask, webglBuild, type Task } from './browser.ts'
import { assertClean, git, head, proofMessage, proofTag, sha256, signingKey, verifyLocal } from './local-proof.ts'
import { demoDigest, groups, imageTargets, inputKeys, previewNeeds, selectedTasks } from './impact.ts'
import { findBaseline, finishReport, requiredGroups, type Image } from './release-cache.ts'
import { configDigest } from './check-image.ts'

const pnpm = (name: string): Task => ({ name, command: ['pnpm', name] })
// Match the hosted checks. The disposable clone can have no node_modules
// when all installed-package tasks have matching signed evidence.
const history: Task = { name: 'audit:history', command: ['node', 'scripts/audit/audit_public_history.mjs'] }
const english: Task = { name: 'audit:english', command: ['node', 'scripts/audit/audit_english.mjs'] }
const links: Task = { name: 'test:links', command: ['node', '--test', 'tests/integration/scripts/documentation.test.ts'] }

// Only the isolated release checkout runs the UI and software WebGL servers
// for the same role concurrently. Each keeps its own data, proxy and API.
function splitRenderers(lanes: Task[][]): Task[][] {
  const software: Task[] = []
  const ui = lanes.map(lane => lane.filter(task => {
    if (task.name !== 'owner-webgl' && task.name !== 'anonymous-webgl') return true
    const ports: NodeJS.ProcessEnv = task.name === 'owner-webgl'
      ? { T3_QA_WEB_PORT: '4211', T3_QA_API_PORT: '8811', T3_QA_DIRECTORY: 'artifacts/owner-qa/software-webgl' }
      : { T3_ANONYMOUS_WEB_PORT: '4212', T3_ANONYMOUS_API_PORT: '8812' }
    software.push({ ...task, env: { ...task.env, ...ports } })
    return false
  }))
  // Keep the two CPU renderers in a single lane. Run the longer guest
  // suite first while the other lanes exercise UI and build images.
  software.sort((a, b) => a.name.localeCompare(b.name))
  return [...ui, software]
}

export function releaseLanes(output: string, workers: number, collaborationWorkers = workers,
  required = new Set(groups), parallel = 1): { preview: Task[][]; prepare: Task[][]; validate: Task[][] } {
  const { full, webgl } = previewNeeds(required)
  // Only short, filtered browser runs can use the spare CPU normally
  // reserved for concurrent role and WebGL servers.
  const files = [...required].filter(name => name.startsWith('fast/'))
  const focused = parallel >= 3 && !webgl && !required.has('test:postgres') && !required.has('fast')
    && files.length > 0 && files.every(name => ['fast/editor', 'fast/walkthrough', 'fast/home-session'].includes(name))
  const browsers = selectedTasks(browserLanes(output, focused ? 4 : workers, collaborationWorkers), required)
  for (const task of browsers.flat()) {
    if (task.command[0].endsWith('/playwright')) task.command.splice(2, 0, '--max-failures=1')
  }
  const images = imageTargets.filter(target => required.has('image-' + target))
    .map(target => ({ name: 'image-' + target, command: ['sh', 'scripts/ci/check-runtime.sh', target] }))
  // The longest groups start first. Never share a port or scanner archive.
  const prepare = [
    [history, english, ...(!required.has('check') ? [links] : [])],
    ...selectedTasks([[pnpm('audit:dependencies'), pnpm('check')], [pnpm('test:postgres')]], required),
  ]
  const preview = focused ? [[fullBuild]] : []
  const builds = [...(full && !focused ? [fullBuild] : []), ...(required.has('audit:full') ? [pnpm('audit:full')] : []), ...(webgl ? [webglBuild] : [])]
  if (focused) {
    // The preview and image use disjoint output paths. The selected files
    // need only the preview, so they can run alongside the workspace check.
    const lane = browsers.find(tasks => tasks[0]?.name === 'fast')
    if (!lane) throw new Error('Missing selected browser files')
    prepare.unshift(lane.splice(0, 1))
    if (images.length) prepare.push(images)
  }
  if (builds.length) prepare.push(builds)
  const roles = parallel >= 4 ? splitRenderers(browsers) : browsers
  const validate = (focused ? roles : [...roles, images]).filter(lane => lane.length)
  const cost = (lane: Task[]) => lane.reduce((sum, task) => {
    if (task.name === 'anonymous-webgl') return sum + 7
    if (task.name.startsWith('owner-chromium-')) return sum + 2
    if (task.name === 'owner-webgl') return sum + 4
    if (['editor', 'viewer', 'fast'].includes(task.name)) return sum + 2
    return sum + 1
  }, 0)
  return {
    preview, prepare,
    validate: validate.sort((a, b) => cost(b) - cost(a)),
  }
}

function checkedImage(output: string, target: string, revision: string): Image {
  const directory = join(output, 'security', target)
  const id = readFileSync(join(directory, 'image.txt'), 'utf8').trim().split('\n').at(-1)
  if (!id || !/^sha256:[a-f0-9]{64}$/.test(id)) throw new Error('Missing image identity for ' + target)
  return { revision, id, config: configDigest(JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))) }
}

function showPlan(required: Set<string>, workers: number, parallel: number, baseline?: string) {
  console.log(baseline ? 'Verified local baseline ' + baseline : 'Full validation. No compatible signed baseline selected.')
  const cached = groups.filter(name => !required.has(name))
  console.log('Reusing', cached.length, 'of', groups.length, 'groups.')
  for (const [phase, lanes] of Object.entries(releaseLanes('/private-output', workers, workers, required, parallel))) {
    if (!lanes.length) continue
    console.log(phase)
    for (const lane of lanes) console.log('  ' + lane.map(task => task.name).join(' → '))
  }
  if (!required.has('fast')) {
    const specs = [...required].filter(name => name.startsWith('fast/'))
    if (specs.length) console.log('Selected browser files:', specs.join(', '))
  }
}

async function main() {
  const flags = new Set(process.argv.slice(2))
  const plan = flags.has('--plan'), sign = flags.has('--sign'), full = flags.has('--full')
  if (flags.size !== process.argv.length - 2 || (plan && sign) || [...flags].some(flag => !['--plan', '--sign', '--full'].includes(flag))) {
    throw new Error('Usage: pnpm ci:local [--plan | --sign] [--full]')
  }
  const sha = head()
  if (!plan) assertClean(sha)
  const ref = proofTag(sha)
  if (sign && git('tag', '--list', ref)) {
    if (full) throw new Error('Cannot replace a signed tag. Run --full without signing or use a new candidate.')
    console.log('Already verified', sha, 'report SHA-256', verifyLocal(sha))
    return
  }
  const signer = sign ? signingKey(sha) : undefined
  const env = cleanEnvironment()
  const policy = join(git('rev-parse', '--path-format=absolute', '--git-common-dir'), 'privacy-guard/policy.json')
  if (!env.T3_PRIVACY_POLICY_FILE && existsSync(policy)) env.T3_PRIVACY_POLICY_FILE = policy
  const { parallel: capacity, workers } = browserCapacity()
  const parallel = availableParallelism() >= 10 && totalmem() >= 16 * 1024 ** 3 ? 4 : Math.min(3, capacity)
  const keys = inputKeys(sha, env)
  const baseline = full ? undefined : findBaseline(sha, resolve('artifacts/local-ci'))
  const required = requiredGroups(keys, baseline)
  console.log('Candidate', sha)
  if (plan && git('status', '--porcelain')) console.log('Planning the committed tree only. Local edits are excluded.')
  showPlan(required, workers, parallel, baseline?.sha)
  if (plan) return
  if (required.has('test:postgres') || imageTargets.some(target => required.has('image-' + target))) {
    try {
      execFileSync('docker', ['info', '--format', '{{.ServerVersion}}'], { env, timeout: 15_000, stdio: 'ignore' })
    } catch { throw new Error('The affected database or image checks need a running Docker engine.') }
  }

  const output = evidenceDirectory()
  const root = mkdtempSync(join(tmpdir(), 't3-checkout-'))
  console.log('Private evidence in', output)
  try {
    execFileSync('git', ['clone', '--quiet', '--no-checkout', '--no-tags', '--shared', '.', root], { env })
    execFileSync('git', ['checkout', '--quiet', '--detach', sha], { cwd: root, env })
    Object.assign(env, {
      CI: 'true', T3_SECURITY_REPORT_DIR: join(output, 'security'), T3_TRIVY_CACHE_DIR: resolve('artifacts/local-ci/trivy'),
      T3_OCI_REVISION: sha, TURBO_CACHE_DIR: resolve('artifacts/local-ci/turbo'), NODE_COMPILE_CACHE: resolve('artifacts/local-ci/node'),
    })
    const passed = new Set<string>()
    const stop = new AbortController()
    const run = async (task: Task) => {
      stop.signal.throwIfAborted()
      try {
        const signal = task.command[0].endsWith('/playwright') ? stop.signal : undefined
        await runTask({ ...task, cwd: join(root, task.cwd ?? '.') }, output, env, signal)
        passed.add(task.name)
      } catch (error) {
        stop.abort(error)
        throw error
      }
    }
    if (required.size) await run({ name: 'install', command: ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts', '--prefer-offline'] })
    const count = required.has('editor') || required.has('viewer') ? await collaborationCapacity(env, root) : workers
    const { preview, prepare, validate } = releaseLanes(output, workers, count, required, parallel)
    await runLanes(preview, 1, run)
    await runLanes(prepare, Math.min(4, parallel + 1), run)
    const demo = passed.has('check') ? demoDigest(join(root, 'apps/web/dist')) : baseline?.demoDigest
    if (!demo) throw new Error('No verified demo output')
    if (baseline && baseline.demoDigest !== demo) {
      console.log('Demo output changed. Checking the demo browser and image.')
      const extra = new Set(['demo', 'image-demo'].filter(name => !required.has(name)))
      for (const name of extra) required.add(name)
      // Complete additional work separately so a late image scan cannot
      // overlap the original scanner, and the prepared plan stays immutable.
      await runLanes(releaseLanes(output, workers, count, extra).validate, parallel, run)
    }
    await runLanes(validate, parallel, run)
    for (const name of ['audit:history', 'audit:english', ...required]) {
      if (!passed.has(name.startsWith('fast/') ? 'fast' : name)) throw new Error('Missing result for ' + name)
    }
    const fresh: Record<string, Image> = {}
    for (const target of imageTargets) {
      if (passed.has('image-' + target)) fresh[target] = checkedImage(output, target, sha)
    }
    if (execFileSync('git', ['status', '--porcelain'], { cwd: root, env, encoding: 'utf8' })) throw new Error('Validation changed the checkout')
    assertClean(sha)
    if (JSON.stringify(inputKeys(sha, env)) !== JSON.stringify(keys)) throw new Error('Validation inputs changed during this run')
    const report = JSON.stringify(finishReport(sha, keys, required, baseline, fresh, demo), null, 2) + '\n'
    writeFileSync(join(output, 'release.json'), report, { mode: 0o600 })
    if (signer) {
      execFileSync('git', ['-c', 'gpg.format=openpgp', 'tag', '--local-user', signer, '-m', proofMessage(sha, report), ref, sha], { stdio: 'inherit' })
      if (verifyLocal(sha) !== sha256(report)) throw new Error('The signed report does not match the local result')
      console.log('Created local signed tag', ref)
    }
    console.log('Local checks passed. No remote refs, images or deployments were published.')
  } finally { rmSync(root, { recursive: true, force: true }) }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main()
