import { randomUUID } from 'node:crypto'
import { lstat, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const codeFile = /^verification-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.txt$/

export async function writeAccountDelivery(directory: string, type: 'verification' | 'bootstrap' | 'recovery', value: string) {
  const name = type === 'verification' ? 'verification-' + randomUUID() + '.txt' : type + '-link.txt'
  const output = join(directory, name)
  const temporary = output + '.' + randomUUID() + '.tmp'
  try {
    // Replace an older delivery atomically, without following an existing link
    // or inheriting a previous file's permissions.
    await writeFile(temporary, value + '\n', { mode: 0o600, flag: 'wx' })
    await rename(temporary, output)
    return output
  } finally { await rm(temporary, { force: true }) }
}

export async function pruneAccountDeliveries(directory: string, now = Date.now()) {
  for (const name of await readdir(directory)) {
    const lifetime = name === 'bootstrap-link.txt' ? 86_400_000 :
      name === 'recovery-link.txt' || codeFile.test(name) ? 15 * 60_000 : 0
    if (!lifetime) continue
    const path = join(directory, name)
    try {
      const file = await lstat(path)
      if (file.isFile() && file.mtimeMs + lifetime <= now) await rm(path)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}
