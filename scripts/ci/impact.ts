import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { release } from 'node:os'
import { browserLanes, type Task } from './browser.ts'
import { sha256 } from './local-proof.ts'

export const imageTargets = ['demo', 'full', 'api'] as const
export const browsers = browserLanes('/plan', 1).flat().map(task => task.name)
const guests = browsers.filter(name => name.startsWith('anonymous-chromium-'))
const owners = browsers.filter(name => name.startsWith('owner-chromium-'))

// The unfiltered fast job also covers new specs. Only known independently
// runnable files get a narrower selector. Never construct a regex from a path.
const fastSpecs = [
  'account-credits', 'account-settings', 'account-usage', 'apartment-viewer', 'arrangement-controls',
  'asset-editing', 'asset-history-links', 'asset-revisions', 'assets', 'building-studio', 'demo-layout',
  'editor', 'energy', 'foundation-agent', 'foundation-agent-credits', 'foundation-registration-status',
  'home-planning', 'home-session', 'i18n', 'official-research', 'private-auth', 'private-loading',
  'project-energy-time', 'project-foundations', 'project-generation', 'project-management', 'public-assets',
  'schematic-views', 'settings', 'solar-timeline', 'unit-inputs', 'walkthrough',
]
const fastGroups = fastSpecs.map(name => 'fast/' + name)
const browserGroups = [...browsers, ...fastGroups]
export const groups = [
  'audit:dependencies', 'check', 'audit:full', 'test:postgres',
  ...imageTargets.map(target => 'image-' + target), ...browserGroups,
]
const web = ['check', 'audit:full', 'image-full', 'image-demo']
// A private form may still affect the public build through shared CSS.
// The actual demo output is compared separately after the build.
const survey = ['check', 'audit:full', 'image-full', 'fast/editor', 'fast/walkthrough', 'fast/home-session']
const studio = [...survey, 'image-demo', 'fast/home-planning', 'fast/private-loading', 'editor', 'viewer', ...owners, 'owner-webgl']
const visit = [...studio, 'asset-visit', 'anonymous-webgl', ...guests, 'fast/apartment-viewer',
  'fast/building-studio', 'fast/demo-layout', 'fast/arrangement-controls', 'demo', 'modules']
const api = ['check', 'test:postgres', 'image-api', ...browserGroups.filter(name => name !== 'demo')]
const browserFiles: Record<string, string[]> = {
  'anonymous-webgl.spec.ts': ['anonymous-webgl'],
  'anonymous.spec.ts': guests, 'anonymous-details.spec.ts': guests,
  'owner-qa.spec.ts': owners, 'owner-webgl.spec.ts': ['owner-webgl'],
  'shared-editor.spec.ts': ['editor'], 'project-viewer.spec.ts': ['viewer'],
  'global-admin.browser.ts': ['admin'], 'private-auth.browser.ts': ['accounts'],
  'analytics.spec.ts': ['analytics'], 'demo.spec.ts': ['demo'],
  'asset-visit-webgl.spec.ts': ['asset-visit'], 'workspace-loading.spec.ts': ['modules'],
}

// Declare the consumers of each input. A move changes both the old and new
// sets. A shared manifest, runner, unclassified path or unusual Git mode
// invalidates every group. A new suite starts with no signed result.
export function consumers(path: string): readonly string[] {
  if (/^(?:(?:README|AGENTS|TEMP-openai-migration-ledger)\.md|(?:docs|specs)\/.+\.md|(?:scripts|tests)\/README\.md)$/.test(path)) return []
  if (path.startsWith('tests/e2e/web/')) {
    const file = path.slice('tests/e2e/web/'.length)
    const name = file.replace(/\.spec\.ts$/, '')
    if (Object.hasOwn(browserFiles, file)) return ['check', ...browserFiles[file]]
    if (file === name + '.spec.ts' && fastSpecs.includes(name)) return ['check', 'fast/' + name]
    return ['check', ...browserGroups]
  }
  if (/^tests\/(?:units|integration)\/api\//.test(path)) return ['check', 'test:postgres']
  if (/^tests\/(?:units|integration)\/.+\.test\.ts$/.test(path)) return ['check']
  if (path.startsWith('tests/e2e/api/')) return ['check', 'test:postgres', ...browserGroups]
  if (/^apps\/web\/src\/private\/survey\/(?:KitchenPlan|SurveyPlan|SurveyPanel|ProjectionForms)\.tsx$/.test(path)) return survey
  // Shared measurements, copy and model data also feed the studio and editor.
  if (path.startsWith('apps/web/src/private/survey/')) return studio
  if (/^apps\/web\/src\/(?:private\/(?:planning|studio)\/|private\/Project(?:Editor|Scene)\.tsx$|editor\/)/.test(path)) return studio
  if (/^apps\/web\/src\/(?:components\/(?:visit\/|(?:FixtureModel|ServiceDetails)\.tsx$)|lib\/(?:worktop|fixture-sizing)\.ts$|walkthrough\/)/.test(path)) return visit
  if (path === 'packages/scene-schema/src/survey.ts') return [...visit, 'image-api', 'test:postgres', 'accounts']
  // The API image packages the public catalog to verify asset references.
  if (path === 'apps/web/public/demo-assets/catalog.json') return [...web, ...browserGroups, 'image-api', 'test:postgres']
  if (path.startsWith('apps/web/src/energy/')) return [...web, ...browserGroups, 'test:postgres']
  if (path.startsWith('apps/web/src/private/')) return [...web, ...browserGroups.filter(name => name !== 'demo')]
  if (/^apps\/web\/(?:src\/|public\/|index\.html$)/.test(path)) {
    const extra = path.endsWith('/fridge-freezer.glb') ? ['test:postgres'] : []
    return [...web, ...browserGroups, ...extra]
  }
  if (path.startsWith('apps/api/src/')) return api
  if (path === 'Dockerfile.api' || path.startsWith('scripts/blender/') ||
      /^scripts\/ci\/smoke-(?:api|blender)-runtime\.mjs$/.test(path)) return ['check', 'image-api']
  if (path === 'Dockerfile' || path === 'scripts/ci/smoke-runtime.sh' ||
      /^docker\/(?:nginx\.conf|api-location\.conf\.template|entrypoint\.sh)$/.test(path)) return ['check', 'image-full', 'image-demo']
  if (path === 'scripts/ci/check-postgres.mjs') return ['check', 'test:postgres']
  if (path === 'scripts/ci/check-image.ts' || path === 'scripts/ci/check-runtime.sh') return ['check', 'image-demo', 'image-full', 'image-api']
  if (/^apps\/web\/(?:playwright.*\.ts|ci-metal\.mjs|ci-webgl\.mjs|ci-browser-server\.ts|guest-servers\.ts)$/.test(path)) return ['check', ...browserGroups]
  return groups
}

export function fingerprints(tree: string, environment: string, policy: string) {
  const inputs = new Map(groups.map(name => [name, [name, environment]]))
  for (const name of ['check', 'audit:full']) inputs.get(name)!.push(policy)
  for (const record of tree.split('\0')) {
    if (!record) continue
    const match = /^(100644|100755) blob [0-9a-f]{40}\t([^\r\n]+)$/.exec(record)
    const affected = match ? consumers(match[2]) : groups
    for (const name of new Set(affected)) inputs.get(name)!.push(record)
  }
  return Object.fromEntries([...inputs].map(([name, records]) => [name, sha256(records.join('\0'))]))
}

export function inputKeys(sha: string, env: NodeJS.ProcessEnv) {
  const tree = execFileSync('git', ['--no-replace-objects', 'ls-tree', '-rz', '--full-tree', sha], { maxBuffer: 8 * 1024 * 1024 })
  const environment = JSON.stringify([process.platform, process.arch, release(), process.version,
    process.env.npm_config_user_agent, env.PLAYWRIGHT_BROWSERS_PATH, env.LANG, env.TZ])
  const policy = env.T3_PRIVACY_POLICY_FILE ? sha256(readFileSync(env.T3_PRIVACY_POLICY_FILE, 'base64')) : 'default'
  return fingerprints(new TextDecoder('utf-8', { fatal: true }).decode(tree), environment, policy)
}

export function selectedTasks(tasks: Task[][], required: Set<string>) {
  const specs = fastSpecs.filter(name => required.has('fast/' + name))
  return tasks.map(lane => lane.flatMap(task => {
    if (required.has(task.name)) return [task]
    if (task.name !== 'fast' || !specs.length) return []
    const selector = '/(' + specs.join('|') + ')[.]spec[.]ts$'
    return [{ ...task, command: [...task.command, selector] }]
  })).filter(lane => lane.length)
}

export function previewNeeds(required: Set<string>) {
  const full = ['fast', 'analytics', 'accounts', 'asset-visit', 'audit:full', ...guests, ...fastGroups].some(name => required.has(name))
  const webgl = ['editor', 'viewer', 'admin', 'owner-webgl', 'anonymous-webgl', ...owners].some(name => required.has(name))
  return { full, webgl }
}

export function demoDigest(directory: string) {
  const hash = createHash('sha256')
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
  if (!files.some(entry => entry.isFile() && entry.name === 'index.html')) throw new Error('Missing demo build')
  for (const entry of files.filter(entry => !entry.isDirectory()).map(entry => {
    if (!entry.isFile()) throw new Error('Unexpected non-file demo output')
    return join(entry.parentPath, entry.name).slice(directory.length + 1)
  }).sort()) {
    const data = readFileSync(join(directory, entry))
    hash.update(JSON.stringify([entry, data.length])).update(data)
  }
  return hash.digest('hex')
}
