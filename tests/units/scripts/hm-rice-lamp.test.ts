import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema, hmRiceLampUrl } from '@t3-designer/asset-schema'

const request = AssetRequestSchema.parse(JSON.parse(readFileSync(
  new URL('../../../scripts/blender/fixtures/hm-rice-lamp-job.json', import.meta.url), 'utf8',
)))

test('the H&M HOME floor lamp uses the published diameter in both plan axes', () => {
  assert.equal(request.kind, 'floor-lamp')
  assert.equal(request.source.url, hmRiceLampUrl)
  assert.equal(request.source.dimensionalStatus, 'manufacturer-specified')
  assert.deepEqual(request.dimensions, [.369, 1.214, .369])
  assert.deepEqual(request.parameters, { sku: '1277534002' })
})

test('the lamp recipe rejects a different article, invalid sizes and additional parameters', () => {
  for (const patch of [
    { source: { ...request.source, url: hmRiceLampUrl.replace('4002', '4001') } },
    { source: { ...request.source, url: undefined } },
    { parameters: { sku: '1277534001' } },
    { parameters: { sku: '1277534002', scale: 2 } },
    { dimensions: [.369, 1.22, .369] },
    { dimensions: [.369, 1.214, 1.6] },
    { dimensions: [1.214, .369, .369] },
  ]) assert.equal(AssetRequestSchema.safeParse({ ...request, ...patch }).success, false)
})
