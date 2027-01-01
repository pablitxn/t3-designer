import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fingerprints, groups, imageTargets } from '../../../scripts/ci/impact.ts'
import { proofMessage, proofTag, sha256 } from '../../../scripts/ci/local-proof.ts'
import { finishReport } from '../../../scripts/ci/release-cache.ts'

// Use a disposable identity and personal keyring isolated from the operator.
test('a descendant can reuse only a signed ancestor report authorized by its current certificate', () => {
  const root = mkdtempSync(join(tmpdir(), 't3-receipt-'))
  const cwd = join(root, 'repo')
  const home = join(root, 'gpg')
  const reports = join(root, 'reports')
  const env = {
    PATH: process.env.PATH, HOME: root, GNUPGHOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.test',
    GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.test',
  }
  function run(command: string, ...args: string[]) {
    return execFileSync(command, args, { cwd, env, encoding: 'utf8', stdio: 'pipe', timeout: 15_000 }).trim()
  }
  const git = (...args: string[]) => run('git', ...args)
  const cacheModule = new URL('../../../scripts/ci/release-cache.ts', import.meta.url).href
  const inspect = () => run(process.execPath, '--input-type=module', '-e',
    'import {findBaseline} from ' + JSON.stringify(cacheModule) + '; console.log(findBaseline(process.argv[1], process.argv[2])?.sha ?? "miss")',
    git('rev-parse', 'HEAD'), reports)
  try {
    mkdirSync(home, { mode: 0o700 })
    mkdirSync(join(cwd, 'scripts/ci'), { recursive: true })
    mkdirSync(join(reports, 'run-base'), { recursive: true })
    git('init', '-q', '-b', 'main')
    run('gpg', '--batch', '--pinentry-mode', 'loopback', '--passphrase', '', '--quick-generate-key',
      'Test <test@example.test>', 'ed25519', 'sign', '1d')
    const key = run('gpg', '--batch', '--armor', '--export', 'test@example.test')
    writeFileSync(join(cwd, 'scripts/ci/local-signer.asc'), key + '\n')
    const pins = join(cwd, 'scripts/ci/local-signers.txt')
    writeFileSync(pins, sha256(key) + '\n')
    git('add', 'scripts')
    git('commit', '-qm', 'test(ci): establish a trusted base')
    const sha = git('rev-parse', 'HEAD')
    const id = 'sha256:' + '3'.repeat(64)
    const images = Object.fromEntries(imageTargets.map(name => [name, { revision: sha, id, config: id }]))
    const raw = JSON.stringify(finishReport(sha, fingerprints('', 'runtime', 'rules'), new Set(groups),
      undefined, images, '2'.repeat(64))) + '\n'
    const report = join(reports, 'run-base/release.json')
    writeFileSync(report, raw)
    assert.equal(inspect(), 'miss')
    git('tag', '-u', 'test@example.test', '-m', proofMessage(sha, raw), proofTag(sha), sha)
    git('commit', '-q', '--allow-empty', '-m', 'test(ci): simulate the next release')
    assert.equal(inspect(), sha)
    writeFileSync(report, raw.replace('sha256:3', 'sha256:4'))
    assert.equal(inspect(), 'miss')
    writeFileSync(report, raw)
    writeFileSync(pins, '0'.repeat(64) + '\n')
    git('commit', '-qam', 'test(ci): remove the trusted certificate')
    assert.equal(inspect(), 'miss')
    git('switch', '-q', '--orphan', 'unrelated')
    git('restore', '--source', sha, '--staged', '--worktree', 'scripts')
    git('commit', '-qm', 'test(ci): independent history with the same files')
    assert.equal(inspect(), 'miss')
  } finally {
    spawnSync('gpgconf', ['--kill', 'gpg-agent'], { env, stdio: 'ignore', timeout: 5000 })
    rmSync(root, { recursive: true, force: true })
  }
})
