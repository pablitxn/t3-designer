import { execFile, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, openSync, closeSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

export type Task = {
  name: string
  command: string[]
  cwd?: string
  env?: NodeJS.ProcessEnv
}

// Keep the full release coverage. Roles that own a real API need separate
// ports and their own disposable data.
const playwright = ['./node_modules/.bin/playwright', 'test']
export const fastCases = ['--grep-invert', '@webgl|workspace-loading[.]spec[.]ts']
export const assetVisit = ['asset-visit-webgl.spec.ts']
export const modulesOnly = ['--grep-invert', '@webgl', 'workspace-loading.spec.ts']
export const editorProjects = ['chromium-mobile-narrow', 'chromium-mobile-wide', 'chromium-desktop']
export const ownerProjects = ['chromium-touch-360', 'chromium-touch-430', 'chromium-desktop']
export const guestProjects = ['chromium-touch-320', 'chromium-touch-430', 'chromium-desktop']

export function browserLanes(output: string, workers: number, collaborationWorkers = workers): Task[][] {
  const local = { CI: 'true', T3_CI_PREBUILT: 'true', T3_PARALLEL_PREVIEWS: 'true' }
  const role = { NODE_ENV: 'development' }
  const task = (name: string, args: string[], env: NodeJS.ProcessEnv = {}, count = 1): Task => ({
    name, cwd: 'apps/web', env: { ...local, ...env },
    command: [...playwright, '--workers=' + count, '--output=' + join(output, name, 'browser'), ...args],
  })
  const config = (name: string) => ['--config', 'playwright.' + name + '.config.ts']
  return [
    [
      task('editor', [...config('shared-editor'), ...editorProjects.flatMap(project => ['--project', project])],
        { ...role, T3_QA_REPORT: join(output, 'editor/results.json') }, collaborationWorkers),
    ],
    [
      task('viewer', config('viewer'), { ...role, T3_VIEWER_EVIDENCE_DIR: join(output, 'viewer') }, collaborationWorkers),
    ],
    [
      // The owner projects share a fixture port with each other, never with the other lanes.
      ...ownerProjects.map(project => task('owner-' + project, [...config('owner'), '--project', project],
        { ...role, T3_QA_OWNER_PROFILE: project.split('-').at(-1) })),
      task('owner-webgl', config('owner'), { ...role, T3_QA_WEBGL: 'true' }),
    ],
    [
      task('fast', fastCases, {}, workers),
      task('asset-visit', assetVisit),
      task('modules', modulesOnly, { T3_CI_PREBUILT: 'false' }),
      task('analytics', config('analytics'), {}, Math.min(2, workers)),
      { name: 'accounts', cwd: 'apps/web', command: ['node', '--run', 'test:accounts'],
        env: { ...local, T3_ACCOUNT_SCREENSHOT: join(output, 'accounts.png') } },
      task('demo', config('demo'), { T3_CI_PREBUILT: 'false' }),
    ],
    [
      task('anonymous-webgl', [...config('anonymous'), 'anonymous-webgl.spec.ts'],
        { ...role, T3_ANONYMOUS_WEBGL: '1', T3_ANONYMOUS_RUN_DIR: join(output, 'anonymous-webgl') }),
      // Separate API lifetimes keep login limits independent across viewports.
      ...guestProjects.map(project => task('anonymous-' + project, [...config('anonymous'),
        'anonymous.spec.ts', 'anonymous-details.spec.ts', '--trace=retain-on-failure', '--project', project],
        { T3_ANONYMOUS_RUN_DIR: join(output, 'anonymous-' + project) })),
    ],
    [task('admin', config('admin'), { ...role, T3_ADMIN_EVIDENCE_DIR: join(output, 'admin') }, Math.min(2, workers))],
  ]
}

export function evidenceDirectory() {
  const root = resolve('artifacts/local-ci')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  return mkdtempSync(join(root, 'run-'))
}

// A release runner never inherits an operator profile, live database URL,
// browser filter, external account, provider key or application secret.
export function cleanEnvironment(): NodeJS.ProcessEnv {
  const keys = ['PATH', 'HOME', 'LANG', 'TMPDIR', 'TZ', 'PNPM_HOME', 'XDG_CACHE_HOME', 'PLAYWRIGHT_BROWSERS_PATH',
    'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG', 'T3_PRIVACY_POLICY_FILE']
  return Object.fromEntries(keys.filter(key => process.env[key]).map(key => [key, process.env[key]]))
}

export async function runTask(task: Task, output: string, env: NodeJS.ProcessEnv, stop?: AbortSignal) {
  stop?.throwIfAborted()
  const [executable, ...args] = task.command
  const path = join(output, task.name + '.log')
  console.log('Starting', task.name)
  const fd = openSync(path, 'wx', 0o600)
  try {
    await new Promise<void>((done, fail) => {
      const child = spawn(executable, args, { cwd: task.cwd, env: { ...env, ...task.env }, stdio: ['ignore', fd, fd] })
      // Interrupt only this child and wait for Playwright to close its servers
      // and write its trace before the checkout is removed.
      const interrupt = () => { child.kill('SIGINT') }
      stop?.addEventListener('abort', interrupt, { once: true })
      child.once('error', fail)
      child.once('close', (code, signal) => {
        stop?.removeEventListener('abort', interrupt)
        if (stop?.aborted) fail(stop.reason)
        else if (code === 0) done()
        else {
          const error = new Error(task.name + ' failed (' + (signal ?? code) + '). See ' + path)
          console.error(error.message)
          fail(error)
        }
      })
    })
  } finally { closeSync(fd) }
  console.log('Passed', task.name)
}

// Stop issuing work on the first failure. Drain active tasks before cleanup.
export async function runLanes(lanes: Task[][], parallel: number, run: (task: Task) => Promise<void>) {
  if (!Number.isSafeInteger(parallel) || parallel < 1) throw new Error('Expected a positive worker count')
  const pending = [...lanes]
  const failures: unknown[] = []
  async function next() {
    while (pending.length && !failures.length) {
      const lane = pending.shift()!
      for (const task of lane) {
        if (failures.length) return
        try { await run(task) } catch (error) { failures.push(error); return }
      }
    }
  }
  await Promise.all(Array.from({ length: parallel }, next))
  if (failures.length) throw failures[0]
}

export function browserCapacity() {
  const cores = availableParallelism()
  return { parallel: Math.max(1, Math.min(4, Math.floor(cores / 3))), workers: cores >= 6 ? 2 : 1 }
}

export async function collaborationCapacity(env: NodeJS.ProcessEnv, root = process.cwd()) {
  const { workers } = browserCapacity()
  if (process.platform !== 'darwin') return workers
  try {
    await promisify(execFile)(process.execPath, ['ci-metal.mjs'], { cwd: join(root, 'apps/web'), env, timeout: 25_000 })
    env.T3_COLLABORATION_METAL = 'true'
    console.log('Both Chromium variants support Metal for editor and viewer checks.')
    return availableParallelism() >= 10 ? 3 : workers
  } catch {
    console.log('Metal unavailable. Using software WebGL for editor and viewer checks.')
    return workers
  }
}

export const fullBuild: Task = { name: 'build-full', command: ['pnpm', 'build:full', '--outDir', 'artifacts/ci-full'] }
export const webglBuild: Task = { name: 'build-webgl', command: ['node', 'ci-webgl.mjs'], cwd: 'apps/web' }

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 2) throw new Error('Usage: pnpm ci:browser')
  const output = evidenceDirectory()
  const env = cleanEnvironment()
  const { parallel, workers } = browserCapacity()
  const run = (task: Task) => runTask(task, output, env)
  console.log('Private test logs in', output)
  const [collaborationWorkers] = await Promise.all([
    collaborationCapacity(env), runLanes([[fullBuild], [webglBuild]], 2, run),
  ])
  await runLanes(browserLanes(output, workers, collaborationWorkers), parallel, run)
}
