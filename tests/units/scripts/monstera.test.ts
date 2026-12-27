import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema, CreateJobInputSchema, DimensionsSchema, isMonsteraUrl, monsteraUrl } from '@t3-designer/asset-schema'

const request = AssetRequestSchema.parse(JSON.parse(readFileSync(
  new URL('../../../scripts/blender/fixtures/monstera-job.json', import.meta.url), 'utf8',
)))

test('Monstera Leaf preserves the thin woven profile and the exact green variant', () => {
  assert.equal(request.kind, 'rug')
  assert.equal(request.source.url, monsteraUrl)
  assert.deepEqual(request.dimensions, [1.2, .015, 1.6])
  assert.deepEqual(request.parameters, { sku: 'C-MONSTERA' })
  for (const url of [monsteraUrl + '&cmpid=ad', monsteraUrl.split('?')[0] + '?FiltreCouleur=1321&ProductId=341003745']) {
    assert.ok(isMonsteraUrl(url))
    assert.ok(AssetRequestSchema.safeParse({ ...request, source: { ...request.source, url } }).success)
    assert.ok(CreateJobInputSchema.safeParse({ url, dimensions: request.dimensions }).success)
  }
  assert.equal(DimensionsSchema.safeParse(request.dimensions).success, false)
  for (const url of [monsteraUrl.replace('341003745', '123'), monsteraUrl.replace('1321', '1234'),
    monsteraUrl.replace('TU', 'XL'), monsteraUrl.replace('www.', 'other.'),
    monsteraUrl + '&ProductId=341003745', monsteraUrl + '&FiltreCouleur=', monsteraUrl + '&FiltreTaille=TU']) {
    assert.equal(isMonsteraUrl(url), false)
    assert.equal(AssetRequestSchema.safeParse({ ...request, source: { ...request.source, url } }).success, false)
    assert.equal(CreateJobInputSchema.safeParse({ url, dimensions: request.dimensions }).success, false)
  }
  for (const patch of [{ dimensions: [1.2, .05, 1.6] }, { dimensions: [1.2, .015, 1.8] },
    { parameters: { sku: 'C-MON-OLV' } }, { parameters: { ...request.parameters, scale: 2 } }]) {
    assert.equal(AssetRequestSchema.safeParse({ ...request, ...patch }).success, false)
  }
})
