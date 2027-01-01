import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { groups, imageTargets } from './impact.ts'
import { lifetime, sha256, verifyReceipt } from './local-proof.ts'

export type Entry = { input: string; source: string; checkedAt: number }
export type Image = { revision: string; id: string; config: string }
export type Report = {
  version: 2
  sha: string
  completed: string
  demoDigest: string
  checks: Record<string, Entry>
  images: Record<string, Image>
}

const revision = /^[0-9a-f]{40}$/
const digest = /^[0-9a-f]{64}$/
const imageDigest = /^sha256:[0-9a-f]{64}$/
export const seconds = () => Math.floor(Date.now() / 1000)

export function validateReport(report: Report, now: number) {
  const completed = Math.floor(Date.parse(report.completed) / 1000)
  if (report.version !== 2 || !revision.test(report.sha) || !digest.test(report.demoDigest)
    || !Number.isSafeInteger(completed) || completed > now) {
    throw new Error('Unsupported or invalid release report')
  }
  for (const name of groups) {
    const entry = report.checks[name]
    if (!entry || !digest.test(entry.input) || !revision.test(entry.source)
      || !Number.isSafeInteger(entry.checkedAt) || entry.checkedAt > completed || completed - entry.checkedAt > lifetime) {
      throw new Error('Invalid or expired evidence for ' + name)
    }
  }
  for (const target of imageTargets) {
    const image = report.images[target]
    if (image?.revision !== report.checks['image-' + target].source || !imageDigest.test(image.id) || !imageDigest.test(image.config)) {
      throw new Error('Invalid image evidence for ' + target)
    }
  }
}

// Local paths and timestamps are hints only. An unsigned, damaged, expired,
// unrelated or legacy report cannot authorize the omission of a check.
export function findBaseline(sha: string, directory: string) {
  let runs
  try { runs = readdirSync(directory, { withFileTypes: true }) } catch { return }
  const byCommit = new Map<string, string[]>()
  for (const run of runs) {
    if (!run.isDirectory() || !run.name.startsWith('run-')) continue
    const path = join(directory, run.name, 'release.json')
    try {
      const file = lstatSync(path)
      if (!file.isFile() || file.size > 256 * 1024) continue
      const raw = readFileSync(path, 'utf8')
      const report = JSON.parse(raw) as Report
      if (report.version !== 2 || !revision.test(report.sha)) continue
      const candidates = byCommit.get(report.sha) ?? []
      candidates.push(raw)
      byCommit.set(report.sha, candidates)
    } catch { continue }
  }
  if (!byCommit.size) return
  const ancestors = execFileSync('git', ['--no-replace-objects', 'rev-list', '--topo-order', '--max-count=512', sha],
    { encoding: 'utf8' }).trim().split('\n')
  for (const ancestor of ancestors) {
    const candidates = byCommit.get(ancestor)
    if (!candidates) continue
    try {
      const signed = verifyReceipt(ancestor)
      const raw = candidates.find(value => sha256(value) === signed)
      if (!raw) continue
      const report = JSON.parse(raw) as Report
      validateReport(report, seconds())
      return report
    } catch { continue }
  }
}

export function requiredGroups(keys: Record<string, string>, baseline?: Report, now = seconds()) {
  const required = new Set(groups.filter(name => {
    const previous = baseline?.checks[name]
    return !previous || previous.input !== keys[name] || previous.checkedAt > now || now - previous.checkedAt > lifetime
  }))
  if (required.has('fast')) for (const name of groups) if (name.startsWith('fast/')) required.add(name)
  return required
}

export function finishReport(sha: string, keys: Record<string, string>, required: Set<string>, baseline: Report | undefined,
  fresh: Record<string, Image>, demoDigest: string, now = seconds()): Report {
  const checks: Record<string, Entry> = {}
  for (const name of groups) {
    if (required.has(name)) checks[name] = { input: keys[name], source: sha, checkedAt: now }
    else {
      const cached = baseline?.checks[name]
      if (!cached || cached.input !== keys[name]) throw new Error('Missing matching evidence for ' + name)
      // Preserve the original timestamp. A sequence of small edits cannot
      // renew checks which have not actually run.
      checks[name] = cached
    }
  }
  const images: Record<string, Image> = {}
  for (const target of imageTargets) {
    const image = required.has('image-' + target) ? fresh[target] : baseline?.images[target]
    if (!image) throw new Error('Missing checked image for ' + target)
    images[target] = image
  }
  const report: Report = { version: 2, sha, completed: new Date(now * 1000).toISOString(), demoDigest, checks, images }
  validateReport(report, now)
  return report
}
