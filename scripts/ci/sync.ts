import { execFile, spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { assertClean, git, head, proofTag, verifyLocal } from './local-proof.ts'

const execute = promisify(execFile)
const branch = 'refs/heads/main'

export function updatePlan(record: string, sha: string, tag: string, isAncestor: (tip: string) => boolean) {
  const refs = new Map(record.trim().split('\n').map(line => {
    const [oid, name] = line.split('\t')
    return [name, oid]
  }))
  const tip = refs.get(branch)
  const receipt = refs.get('refs/tags/' + proofTag(sha))
  if (!tip || !/^[a-f0-9]{40}$/.test(tip)) throw new Error('Remote main is missing')
  if (receipt && receipt !== tag) throw new Error('Conflicting remote validation tag')
  if (tip !== sha && !isAncestor(tip)) throw new Error('Remote main has moved. Fetch and reconcile before publishing.')
  return { tip, ready: tip === sha && receipt === tag }
}

async function main() {
  const flags = process.argv.slice(2)
  const push = flags[0] === '--push'
  const remotes = push ? flags.slice(1) : flags
  if (remotes.length !== 2 || new Set(remotes).size !== 2 || remotes.some(name => !/^[\w][\w.-]*$/.test(name))) {
    throw new Error('Usage: pnpm ci:sync [--push] <first-remote> <second-remote>')
  }
  const sha = head()
  assertClean(sha)
  const proof = verifyLocal(sha)
  const ref = 'refs/tags/' + proofTag(sha)
  const tag = git('rev-parse', '--verify', ref + '^{tag}')
  const urls = remotes.map(name => {
    const url = git('remote', 'get-url', '--push', '--all', name)
    if (url.includes('\n') || url !== git('remote', 'get-url', name)) {
      throw new Error('Expected one matching fetch and push URL for ' + name)
    }
    return url
  })
  if (new Set(urls).size !== 2) throw new Error('Expected two different repositories')
  const inspect = async (remote: string) => {
    const { stdout } = await execute('git', ['ls-remote', '--refs', remote, branch, ref], { timeout: 30_000 })
    const plan = updatePlan(stdout, sha, tag, tip =>
      spawnSync('git', ['--no-replace-objects', 'merge-base', '--is-ancestor', tip, sha]).status === 0)
    console.log(remote, plan.tip, plan.ready ? 'synchronized' : 'pending')
    return { remote, ...plan }
  }
  const plan = await Promise.all(remotes.map(inspect))
  console.log('Verified candidate', sha, 'report SHA-256', proof)
  if (!push || plan.every(item => item.ready)) return
  assertClean(sha)
  // Use immutable object IDs. Git rejects non-fast-forwards and tag rewrites.
  // An interrupted two-forge publication can resume on the missing side.
  const results = await Promise.allSettled(plan.filter(item => !item.ready).map(async ({ remote }) => {
    await execute('git', ['push', '--atomic', '--no-follow-tags', remote, sha + ':' + branch, tag + ':' + ref],
      { timeout: 300_000, maxBuffer: 1024 * 1024 })
  }))
  const after = await Promise.all(remotes.map(inspect))
  for (const result of results) if (result.status === 'rejected') throw result.reason
  if (!after.every(item => item.ready)) throw new Error('Incomplete publication. Review both remote tips before resuming.')
  console.log('Both main refs and receipts match. Check hosted results before promotion.')
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main()
