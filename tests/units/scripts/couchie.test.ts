import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema } from '@t3-designer/asset-schema'

const request = (mode: string) => AssetRequestSchema.parse(JSON.parse(readFileSync(
  new URL(`../../../scripts/blender/fixtures/couchie-${mode}-job.json`, import.meta.url), 'utf8',
)))

test('one Couchie uses the same two mattress layers and Wine finish in all four poses', () => {
  const sofa = request('sofa')
  const [width, height, depth] = sofa.dimensions
  const layer = .18
  for (const [mode, dimensions] of Object.entries({
    sofa: [2, .72, 1], lounge: [width, height - layer, depth * 2],
    single: [width, layer * 2, depth], double: [width, layer, depth * 2],
  })) {
    const job = request(mode)
    assert.equal(job.kind, 'modular-sofa')
    assert.equal(job.id, `couchie-wine-${mode}`)
    assert.deepEqual(job.parameters, { variant: '52495204876626', mode })
    assert.deepEqual(job.material, sofa.material)
    assert.deepEqual(job.dimensions, dimensions)
    assert.equal(job.source.dimensionalStatus, mode === 'sofa' ? 'manufacturer-specified' : 'estimated')
  }
})

test('the modular sofa accepts only the referenced product and mode-specific envelope', () => {
  const job = request('lounge')
  for (const patch of [
    { source: { ...job.source, url: 'https://example.com/other' } },
    { parameters: { ...job.parameters, variant: 'other' } },
    { parameters: { ...job.parameters, mode: 'corner' } },
    { parameters: { ...job.parameters, mode: 'double' } },
    { parameters: { ...job.parameters, extra: true } },
    { dimensions: [2, .54, 1] },
  ]) assert.equal(AssetRequestSchema.safeParse({ ...job, ...patch }).success, false)
})
