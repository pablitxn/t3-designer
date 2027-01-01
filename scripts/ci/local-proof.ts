import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const lifetime = 24 * 60 * 60
const gitOptions = { encoding: 'utf8' as const, maxBuffer: 64 * 1024, timeout: 15_000 }
export const git = (...args: string[]) => execFileSync('git', ['--no-replace-objects', ...args], gitOptions).trim()
export const head = () => git('rev-parse', '--verify', 'HEAD^{commit}')
export const proofTag = (sha: string) => 'local-ci/' + sha

// The tag points directly at the tested commit, without creating a second
// application commit. Only the public summary is shared with the forges.
export function sha256(data: string) {
  return createHash('sha256').update(data).digest('hex')
}

function receipt(sha: string, digest: string) {
  return 'T3 local validation v1\n\ncommit ' + sha + '\nchecks quality postgres browser demo full api\nreport-sha256 ' + digest
}

export const proofMessage = (sha: string, report: string) => receipt(sha, sha256(report))

export function assertClean(sha: string) {
  if (head() !== sha || git('status', '--porcelain', '--untracked-files=normal')) {
    throw new Error('The local check requires the exact clean commit. Commit or isolate your changes first.')
  }
}

export function assertProof(tag: string, sha: string, verification: string, now: number) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid source revision')
  const prefix = 'object ' + sha + '\ntype commit\ntag ' + proofTag(sha) + '\ntagger '
  const message = tag.slice(tag.indexOf('\n\n') + 2)
  const digest = message.match(/\nreport-sha256 ([0-9a-f]{64})\n-----BEGIN PGP SIGNATURE-----\n/)?.[1]
  if (!tag.startsWith(prefix) || !digest || !message.startsWith(receipt(sha, digest) + '\n-----BEGIN PGP SIGNATURE-----\n')) {
    throw new Error('The signed validation does not cover this commit and check set')
  }
  const signatures = verification.split('\n').filter(line => line.startsWith('[GNUPG:] VALIDSIG '))
  const created = Number(signatures[0]?.split(' ')[4])
  if (signatures.length !== 1 || !Number.isSafeInteger(created) || created > now || now - created > lifetime
    || /\[GNUPG:\] (?:BADSIG|ERRSIG|EXPSIG|EXPKEYSIG|REVKEYSIG|KEYEXPIRED|KEYREVOKED|SIGEXPIRED)\b/.test(verification)) {
    throw new Error('Missing, ambiguous, expired or untrusted local signature')
  }
  return digest
}

// The public certificate and its pin are checked in. An environment variable
// or push option cannot substitute a key from the runner's personal keyring.
export function approvedKey(publicKey: string, pins: string) {
  const key = publicKey.trim().replaceAll('\r\n', '\n')
  if (!key.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----') || key.includes('PRIVATE KEY') || key.length > 65536
    || !pins.split(/\r?\n/).includes(sha256(key))) throw new Error('Unapproved local validation key')
  return key
}

// Choose the signing identity from the reviewed certificate. Do not silently
// fall back to another personal key after running the whole suite.
export function releaseKey(sha: string) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid source revision')
  return approvedKey(git('show', sha + ':scripts/ci/local-signer.asc'), git('show', sha + ':scripts/ci/local-signers.txt'))
}

export function signingKey(sha: string) {
  const key = releaseKey(sha)
  const keys = execFileSync('gpg', ['--batch', '--no-options', '--with-colons', '--show-keys'],
    { ...gitOptions, input: key + '\n' }).split('\n')
  const fingerprint = keys.find(line => line.startsWith('fpr:'))?.split(':')[9]
  if (!fingerprint || !/^[A-F0-9]{40,64}$/.test(fingerprint) || keys.filter(line => line.startsWith('pub:')).length !== 1) {
    throw new Error('Provide exactly one approved signing certificate')
  }
  execFileSync('gpg', ['--batch', '--list-secret-keys', fingerprint], { ...gitOptions, stdio: 'ignore' })
  return fingerprint
}

// An ancestor is evidence only when the current checker trusts its signer.
// Never load the verifier or trust material from the cached report.
export function verifyReceipt(sha: string) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid source revision')
  const key = releaseKey(head())
  const ref = 'refs/tags/' + proofTag(sha)
  const tagId = git('rev-parse', '--verify', ref + '^{tag}')
  const tag = git('cat-file', 'tag', tagId)
  const home = mkdtempSync(join(tmpdir(), 't3-verify-'))
  try {
    const env = { PATH: process.env.PATH, HOME: home, GNUPGHOME: home, LC_ALL: 'C' }
    execFileSync('gpg', ['--batch', '--no-options', '--no-autostart', '--import', '--import-options', 'import-minimal'],
      { ...gitOptions, input: key + '\n', env, stdio: ['pipe', 'ignore', 'pipe'] })
    const result = spawnSync('git', ['--no-replace-objects', '-c', 'gpg.program=gpg', 'verify-tag', '--raw', tagId], { ...gitOptions, env })
    if (result.status !== 0) throw new Error('Unverified local validation tag')
    return assertProof(tag, sha, result.stderr, Math.floor(Date.now() / 1000))
  } finally { rmSync(home, { recursive: true, force: true }) }
}

export function verifyLocal(sha: string) {
  if (head() !== sha) throw new Error('Checkout does not match the requested revision')
  return verifyReceipt(sha)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [first, second, ...extra] = process.argv.slice(2)
  const report = first === '--commit' ? undefined : first
  const sha = first === '--commit' ? second : report ? head() : process.env.CI_COMMIT_SHA
  if (!sha || extra.length || (second && first !== '--commit')) throw new Error('Expected a CI revision or local release report')
  const digest = verifyLocal(sha)
  if (report && sha256(readFileSync(report, 'utf8')) !== digest) throw new Error('The local image report has changed')
  console.log('Verified local checks for', sha, 'report SHA-256', digest)
}
