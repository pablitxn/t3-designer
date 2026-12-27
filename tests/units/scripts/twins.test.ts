import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema } from '@t3-designer/asset-schema'

const jobs = ['large', 'small'].map(size => AssetRequestSchema.parse(JSON.parse(
  readFileSync(new URL(`../../../scripts/blender/fixtures/twins-${size}-job.json`, import.meta.url), 'utf8'),
)))

test('Twins is a pair of individually placeable tables at the published diameters and heights', () => {
  assert.deepEqual(jobs.map(job => job.dimensions), [[.5, .45, .5], [.4, .4, .4]])
  assert.equal(jobs[0].source.url, jobs[1].source.url)
  assert.deepEqual(jobs.map(job => job.id), ['twins-large', 'twins-small'])
  for (const [index, job] of jobs.entries()) {
    assert.equal(job.kind, 'nesting-table')
    assert.deepEqual(job.parameters, { sku: '166089', size: index === 0 ? 'large' : 'small' })
    assert.equal(job.source.dimensionalStatus, 'manufacturer-specified')
    assert.equal(job.source.references?.[0], 'https://assets.maisonsdumonde.com/technical-docs/166089_fiche-de-montage.pdf')
    for (const patch of [
      { dimensions: jobs[1-index].dimensions },
      { dimensions: [job.dimensions[0], job.dimensions[1], .61] },
      { source: { ...job.source, url: 'https://example.com/166089.htm' } },
      { parameters: { ...job.parameters, sku: '166088' } },
      { parameters: { ...job.parameters, size: 'both' } },
      { parameters: { ...job.parameters, thickness: .018 } },
    ]) assert.equal(AssetRequestSchema.safeParse({ ...job, ...patch }).success, false)
  }
})
