import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema, isKanaUrl } from '@t3-designer/asset-schema'

const job = AssetRequestSchema.parse(JSON.parse(readFileSync(
  new URL('../../../scripts/blender/fixtures/kana-job.json', import.meta.url), 'utf8',
)))

test('the SKLUM Kana pack produces one separately placeable fir green chair', () => {
  assert.equal(job.kind, 'dining-chair')
  assert.deepEqual(job.parameters, { sku: '219117-616528' })
  assert.deepEqual(job.dimensions, [.49, .79, .51])
  assert.equal(job.source.dimensionalStatus, 'manufacturer-specified')
  for (const patch of [
    { dimensions: [1.96, .79, .51] }, { dimensions: [.54, .81, .565] },
    { parameters: { sku: '516394-005' } }, { parameters: { sku: '219117-616529' } },
    { parameters: { ...job.parameters, count: 4 } },
  ]) assert.equal(AssetRequestSchema.safeParse({ ...job, ...patch }).success, false)
})

test('the Kana URL must select the correct finish exactly once, with or without tracking', () => {
  const link = job.source.url
  assert.ok(link)
  const page = link.split('?')[0]
  for (const url of [link, page + '?gad_source=1&id_c=616528#details']) {
    assert.ok(isKanaUrl(url))
    assert.ok(AssetRequestSchema.safeParse({ ...job, source: { ...job.source, url } }).success)
  }
  for (const url of [undefined, page, page + '#?id_c=616528', page + '?id_c=616529', link + '&id_c=',
    link + '&id_c=616528', link.replace('219117', '219118'), link.replace('sklum.com', 'example.org')]) {
    assert.equal(isKanaUrl(url), false)
    assert.equal(AssetRequestSchema.safeParse({ ...job, source: { ...job.source, url } }).success, false)
  }
})
