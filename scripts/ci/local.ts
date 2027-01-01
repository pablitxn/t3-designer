import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { browserCapacity, browserLanes, cleanEnvironment, collaborationCapacity, evidenceDirectory, fullBuild, runLanes, runTask, webglBuild, type Task } from './browser.ts'
import { assertClean, git, head, proofMessage, proofTag, sha256, signingKey, verifyLocal } from './local-proof.ts'
import { demoDigest, groups, imageTargets, inputKeys, previewNeeds, selectedTasks } from './impact.ts'
import { findBaseline, finishReport, requiredGroups, type Image } from './release-cache.ts'
import { configDigest } from './check-image.ts'

const pnpm = (name: string): Task => ({ name, command: ['pnpm', name] })
export function releaseLanes(output: string, workers: number, collaborationWorkers = workers,
  required = new Set(groups)): { prepare: Task[][]; validate: Task[][] } {
  const { full, webgl } = previewNeeds(required)
  const browsers = selectedTasks(browserLanes(output, workers, collaborationWorkers), required)
  const images = imageTargets.filter(target => required.has('image-' + target))
    .map(target => ({ name: 'image-' + target, command: ['sh', 'scripts/ci/check-runtime.sh', target] }))
  // The longest groups start first. Never share a port or scanner archive.
  const validate = [...browsers, images].filter(lane => lane.length)
  const cost = (lane: Task[]) => lane.reduce((sum, task) => {
    if (task.name === 'anonymous-webgl') return sum + 4
    if (task.name === 'owner-webgl') return sum + 3
    if (['editor', 'viewer', 'fast'].includes(task.name)) return sum + 2
    return sum + 1
  }, 0)
  return {
    prepare: [
      [pnpm('audit:history'), pnpm('audit:english')],
      ...selectedTasks([[pnpm('audit:dependencies'), pnpm('check')], [pnpm('test:postgres')]], required),
      [...(full ? [fullBuild] : []), ...(required.has('audit:full') ? [pnpm('audit:full')] : []), ...(webgl ? [webglBuild] : [])],
    ].filter(lane => lane.length),
    validate: validate.sort((a, b) => cost(b) - cost(a)),
  }
}

function checkedImage(output: string, target: string, revision: string): Image {
  const directory = join(output, 'security', target)
  const id = readFileSync(join(directory, 'image.txt'), 'utf8').trim().split('\n').at(-1)
  if (!id || !/^sha256:[a-f0-9]{64}$/.test(id)) throw new Error('Missing image identity for ' + target)
  return { revision, id, config: configDigest(JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))) }
}

function showPlan(required: Set<string>, workers: number, baseline?: string) {
  console.log(baseline ? 'Verified local baseline ' + baseline : 'Full validation. No compatible signed baseline selected.')
  const cached = groups.filter(name => !required.has(name))
  console.log('Reusing', cached.length, 'of', groups.length, 'groups.')
  for (const [phase, lanes] of Object.entries(releaseLanes('/private-output', workers, workers, required))) {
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
  const { parallel, workers } = browserCapacity()
  const keys = inputKeys(sha, env)
  const baseline = full ? undefined : findBaseline(sha, resolve('artifacts/local-ci'))
  const required = requiredGroups(keys, baseline)
  console.log('Candidate', sha)
  if (plan && git('status', '--porcelain')) console.log('Planning the committed tree only. Local edits are excluded.')
  showPlan(required, workers, baseline?.sha)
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
    const run = async (task: Task) => {
      await runTask({ ...task, cwd: join(root, task.cwd ?? '.') }, output, env)
      passed.add(task.name)
    }
    if (required.size) await run({ name: 'install', command: ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts', '--prefer-offline'] })
    const count = required.has('editor') || required.has('viewer') ? await collaborationCapacity(env, root) : workers
    const { prepare } = releaseLanes(output, workers, count, required)
    await runLanes(prepare, Math.min(4, parallel + 1), run)
    const demo = passed.has('check') ? demoDigest(join(root, 'apps/web/dist')) : baseline?.demoDigest
    if (!demo) throw new Error('No verified demo output')
    if (baseline && baseline.demoDigest !== demo) {
      console.log('Demo output changed. Checking the demo browser and image.')
      required.add('image-demo')
      required.add('demo')
    }
    const { validate } = releaseLanes(output, workers, count, required)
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
