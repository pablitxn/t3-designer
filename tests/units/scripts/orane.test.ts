import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema, isOraneUrl, oraneUrl } from '@t3-designer/asset-schema'

const job = AssetRequestSchema.parse(JSON.parse(readFileSync(
  new URL('../../../scripts/blender/fixtures/orane-job.json', import.meta.url), 'utf8',
)))

test('Orane keeps the 78 cm shade through the full range of installation drops', () => {
  assert.equal(job.kind, 'pendant-light')
  assert.deepEqual(job.parameters, { sku: '202688' })
  assert.equal(job.source.dimensionalStatus, 'estimated')
  for (const height of [.3, .85, 1]) {
    const source: typeof job.source = { ...job.source, url: oraneUrl + '?utm_source=shopping#details' }
    assert.ok(AssetRequestSchema.safeParse({ ...job, source, dimensions: [.78, height, .78] }).success)
  }
  for (const dimensions of [[.78, .12, .78], [.78, .299, .78], [.78, 1.001, .78], [.79, .85, .78], [.78, .85, .75]]) {
    assert.equal(AssetRequestSchema.safeParse({ ...job, dimensions }).success, false)
  }
})

test('the Orane builder requires the exact SKU and reference page', () => {
  assert.ok(isOraneUrl(job.source.url))
  for (const url of [undefined, oraneUrl + '/other', oraneUrl.replace('92365', '92366'),
    oraneUrl.replace('.com/', '.com.example.org/'), 'https://example.org/?url=' + oraneUrl]) {
    assert.equal(isOraneUrl(url), false)
    assert.equal(AssetRequestSchema.safeParse({ ...job, source: { ...job.source, url } }).success, false)
  }
  for (const parameters of [{ sku: '202687' }, { ...job.parameters, diameter: 1 }]) {
    assert.equal(AssetRequestSchema.safeParse({ ...job, parameters }).success, false)
  }
})
