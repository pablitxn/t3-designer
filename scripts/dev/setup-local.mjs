import { randomBytes } from 'node:crypto'
import { link, readFile, rm, rmdir, writeFile } from 'node:fs/promises'

const directory = new URL('../../docker/', import.meta.url)
const target = new URL('.env', directory)
const legacyDirectory = new URL('../../deploy/local/', import.meta.url)
const legacyTarget = new URL('.env', legacyDirectory)
const next = 'Next: pnpm local:up'

// Reuse the credentials for existing Compose volumes. Linking the old file
// creates the new path without replacing an existing configuration.
const migrated = await link(legacyTarget, target).then(() => true, error => {
  if (error.code !== 'ENOENT' && error.code !== 'EEXIST') throw error
  return false
})

if (migrated) {
  await rm(legacyTarget, { force: true })
  for (const path of [legacyDirectory, new URL('../', legacyDirectory)]) {
    await rmdir(path).catch(error => {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTEMPTY') throw error
    })
  }
  console.log(`Moved existing Compose settings to docker/.env. ${next}`)
} else {
  const template = await readFile(new URL('.env.example', directory), 'utf8')
  const content = template
    .replace(/^T3_POSTGRES_PASSWORD=$/m, `T3_POSTGRES_PASSWORD=${randomBytes(32).toString('hex')}`)
    .replace(/^T3_AUTH_SECRET=$/m, `T3_AUTH_SECRET=${randomBytes(48).toString('hex')}`)
  try {
    await writeFile(target, content, { flag: 'wx', mode: 0o600 })
    console.log(`Created docker/.env with independent local secrets. ${next}`)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    console.log(`docker/.env already exists; kept all existing values. ${next}`)
  }
}
