/** Install the Linux CLI for disposable CI and image builds without lifecycle scripts. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

// The fallback shell file in the npm wrapper has no shebang. Turbo spawns
// pnpm directly, so Linux needs the executable from the platform package.
const version = '12.31.0'
const integrity = new Map([
  ['x64', 'FbXjzFxWxRxmNgeD6M6/YIHQuA+z3/hyvlPqCvrfe8aN0vekv+QUp7FrutIwqd2iqhOSuZWQHCTulRdCV/Qz6g=='],
  ['arm64', 'zsHXvsTqMDcydOY6DGD4JeNqWJD74IGPk+UodofXCAqBQza1BKnatmJJgoryqP6Mspnc4+cIdGXSlykB4mwbHg=='],
])
const expected = integrity.get(process.arch)
if (process.platform !== 'linux' || !expected) throw new Error('Expected a Linux x64 or arm64 build host with glibc')
if (JSON.parse(readFileSync('package.json', 'utf8')).packageManager !== 'pnpm@' + version) {
  throw new Error('Update the pinned pnpm version and both registry integrity values together')
}
const destination = process.argv[2]
if (!destination || !isAbsolute(destination)) throw new Error('Expected an absolute path for a new pnpm directory')
const name = 'exe.linux-' + process.arch
const url = 'https://registry.npmjs.org/@pnpm/' + name + '/-/' + name + '-' + version + '.tgz'
const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(90_000) })
if (!response.ok) throw new Error('Unable to download pnpm, HTTP ' + response.status)
const input = Buffer.from(await response.arrayBuffer())
if (createHash('sha512').update(input).digest('base64') !== expected) throw new Error('Unexpected pnpm archive integrity')
mkdirSync(destination, { mode: 0o755 })
execFileSync('tar', ['-xzf', '-', '-C', destination, '--strip-components=1', 'package/pnpm'], { input })
const installed = execFileSync(join(destination, 'pnpm'), ['--version'], { encoding: 'utf8' }).trim()
if (installed !== version) throw new Error('Unexpected pnpm version')
console.log('Verified pnpm', installed, process.arch)
