import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { browserCapacity, browserLanes, cleanEnvironment, collaborationCapacity, evidenceDirectory, fullBuild, runLanes, runTask, webglBuild, type Task } from './browser.ts'
import { assertClean, git, head, proofMessage, proofTag, sha256, signingKey, verifyLocal } from './local-proof.ts'
import { configDigest } from './check-image.ts'

const imageTargets = ['demo', 'full', 'api']
const pnpm = (name: string): Task => ({ name, command: ['pnpm', name] })
export function releaseLanes(output: string, workers: number, collaborationWorkers = workers): { prepare: Task[][]; validate: Task[][] } {
  const browsers = browserLanes(output, workers, collaborationWorkers)
  return {
    prepare: [
      [pnpm('audit:dependencies'), pnpm('audit:history'), pnpm('audit:english'), pnpm('check')],
      [fullBuild, pnpm('audit:full'), webglBuild],
      [pnpm('test:postgres')],
    ],
    validate: [
      browsers[0],
      browsers[1],
      // Reuse the scanner DB. One archive at a time bounds peak disk use.
      imageTargets.map(target => ({ name: 'image-' + target, command: ['sh', 'scripts/ci/check-runtime.sh', target] })),
      ...browsers.slice(2),
    ],
  }
}

async function main() {
  const flags = process.argv.slice(2)
  if (flags.length > 1 || flags.some(flag => !['--plan', '--sign'].includes(flag))) {
    throw new Error('Usage: pnpm ci:local [--plan | --sign]')
  }
  const { parallel, workers } = browserCapacity()
  if (flags.includes('--plan')) {
    for (const [phase, lanes] of Object.entries(releaseLanes('/private-output', workers))) {
      console.log(phase)
      for (const lane of lanes) console.log('  ' + lane.map(task => task.name).join(' → '))
    }
    return
  }
  const sha = head()
  assertClean(sha)
  const ref = proofTag(sha)
  if (flags.includes('--sign') && git('tag', '--list', ref)) {
    console.log('Already verified', sha, 'report SHA-256', verifyLocal(sha))
    return
  }
  const signer = flags.includes('--sign') ? signingKey(sha) : undefined
  const env = cleanEnvironment()
  const policy = join(git('rev-parse', '--path-format=absolute', '--git-common-dir'), 'privacy-guard/policy.json')
  if (!env.T3_PRIVACY_POLICY_FILE && existsSync(policy)) env.T3_PRIVACY_POLICY_FILE = policy
  try {
    execFileSync('docker', ['info', '--format', '{{.ServerVersion}}'], { env, timeout: 15_000, stdio: 'ignore' })
  } catch {
    throw new Error('Release validation needs a running Docker engine for PostgreSQL and image checks. Use pnpm ci:browser for browser tests only.')
  }
  const output = evidenceDirectory()
  const root = mkdtempSync(join(tmpdir(), 't3-checkout-'))
  console.log('Checking', sha, 'with private evidence in', output)
  try {
    // A clean checkout excludes local configuration, stale builds and unrelated
    // modifications made by another editor while the release is being checked.
    execFileSync('git', ['clone', '--quiet', '--no-checkout', '--no-tags', '--shared', '.', root], { env })
    execFileSync('git', ['checkout', '--quiet', '--detach', sha], { cwd: root, env })
    Object.assign(env, {
      CI: 'true', T3_SECURITY_REPORT_DIR: join(output, 'security'), T3_TRIVY_CACHE_DIR: resolve('artifacts/local-ci/trivy'),
      T3_OCI_REVISION: sha, TURBO_CACHE_DIR: resolve('artifacts/local-ci/turbo'), NODE_COMPILE_CACHE: resolve('artifacts/local-ci/node'),
    })
    const run = (task: Task) => runTask({ ...task, cwd: join(root, task.cwd ?? '.') }, output, env)
    await run({ name: 'install', command: ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts', '--prefer-offline'] })
    const { prepare, validate } = releaseLanes(output, workers, await collaborationCapacity(env, root))
    await runLanes(prepare, Math.min(3, parallel), run)
    await runLanes(validate, parallel, run)
    const images = Object.fromEntries(imageTargets.map(target => {
      const directory = join(output, 'security', target)
      const file = join(directory, 'image.txt')
      const id = readFileSync(file, 'utf8').trim().split('\n').at(-1)
      if (!id || !/^sha256:[a-f0-9]{64}$/.test(id)) throw new Error('Missing image identity for ' + target)
      return [target, { id, config: configDigest(JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))) }]
    }))
    if (execFileSync('git', ['status', '--porcelain'], { cwd: root, env, encoding: 'utf8' })) throw new Error('Validation changed the checkout')
    assertClean(sha)
    const report = JSON.stringify({ sha, images, completed: new Date().toISOString() }, null, 2) + '\n'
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
