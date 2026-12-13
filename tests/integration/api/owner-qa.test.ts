import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { ownerFixtures } from '../../e2e/api/owner-qa-backend.ts'

test('owner WebGL provisions only the standard owner alongside the bootstrap administrator', () => {
  assert.deepEqual(ownerFixtures(true), [
    { email: 'owner-standard@example.test', name: 'Owner QA standard', tier: 'standard',
      grant: { sourceKey: 'qa:standard', reason: 'Synthetic owner QA scenarios' } },
  ])
})

test('owner fixture profiles cover the full identity matrix without sharing case accounts across viewports', () => {
  const full = ownerFixtures(false)
  const combined = new Set<string>()
  assert.equal(full.length, 123)
  for (const profile of ['360', '430', 'desktop']) {
    const fixtures = ownerFixtures(false, profile)
    assert.equal(fixtures.length, 43)
    assert.deepEqual(fixtures, full.filter(user => !/-\d\d-/.test(user.email) || user.email.endsWith(`-${profile}@example.test`)))
    for (const user of fixtures) combined.add(user.email)
  }
  assert.deepEqual(combined, new Set(full.map(user => user.email)))
  assert.throws(() => ownerFixtures(false, 'unknown'), /T3_QA_OWNER_PROFILE/)
})

test('QA executable fails closed before opening storage when exposed or configured for external services', async t => {
  const entry = fileURLToPath(new URL('../../e2e/api/owner-qa-backend.ts', import.meta.url))
  const environment = { PATH: process.env.PATH, NODE_ENV: 'development', T3_OWNER_QA: 'isolated-fixtures' }
  for (const [name, changes] of Object.entries({
    production: { NODE_ENV: 'production' },
    missingOptIn: { T3_OWNER_QA: '' },
    remoteOrigin: { T3_QA_ORIGIN: 'http://example.test:4189' },
    existingLibrary: { T3_QA_DIRECTORY: 'artifacts/asset-library' },
    postgres: { T3_DATABASE_URL: 'postgres://synthetic.invalid/qa' },
    hostedKey: { OPENAI_API_KEY: 'synthetic-test-value' },
    codexKey: { CODEX_API_KEY: 'synthetic-test-value' },
    externalTelemetry: { OTEL_EXPORTER_OTLP_ENDPOINT: 'https://synthetic.invalid' },
  })) await t.test(name, async () => {
    await assert.rejects(promisify(execFile)(process.execPath, [entry], { env: { ...environment, ...changes }, timeout: 10_000 }),
      error => error instanceof Error && error.message.includes('Owner QA requires explicit development'))
  })
})
