import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema } from '@t3-designer/asset-schema'

const job = AssetRequestSchema.parse(JSON.parse(readFileSync(
  new URL('../../../scripts/blender/fixtures/laia-job.json', import.meta.url), 'utf8',
)))

test('Laia swaps width and height when hung horizontally and keeps its 5 cm depth', () => {
  assert.equal(job.kind, 'wall-mirror')
  assert.deepEqual(job.parameters, { model: 'laia', orientation: 'vertical' })
  assert.deepEqual(job.dimensions, [.58, 1.14, .05])
  assert.equal(job.source.dimensionalStatus, 'manufacturer-specified')
  const horizontal = { ...job, parameters: { model: 'laia', orientation: 'horizontal' } }
  assert.equal(AssetRequestSchema.safeParse(horizontal).success, false)
  assert.equal(AssetRequestSchema.safeParse({ ...horizontal, dimensions: [1.14, .58, .05] }).success, true)
})

test('the Laia recipe is specific to the referenced mirror and its two mounting orientations', () => {
  for (const patch of [
    { source: { ...job.source, url: 'https://example.com/another-mirror' } },
    { parameters: { ...job.parameters, model: 'other' } },
    { parameters: { ...job.parameters, orientation: 'diagonal' } },
    { parameters: { ...job.parameters, extra: true } },
    { dimensions: [.58, 1.14, .06] },
  ]) assert.equal(AssetRequestSchema.safeParse({ ...job, ...patch }).success, false)
})
