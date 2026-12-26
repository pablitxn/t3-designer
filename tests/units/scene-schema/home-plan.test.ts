import assert from 'node:assert/strict'
import test from 'node:test'
import { HomePlanSchema, PlanItemSchema, lineEstimate, maxPlanCents, maxPlanItems, planTotals, type PlanItem } from '@t3-designer/scene-schema'

const paint: PlanItem = {
  id: 'paint', name: 'Washable paint', category: 'paint', room: 'Kitchen', status: 'planned',
  quantityMillis: 10000, unit: 'L', unitCents: 1250, spentCents: null, supplier: '', link: '', notes: '', model: null,
}
const installation: PlanItem = { ...paint, id: 'work', name: 'Installation', category: 'services', unit: 'job', quantityMillis: 1000, unitCents: 30000, spentCents: 10000 }
const plan = { currency: 'EUR', limitCents: 50000, items: [paint, installation] }

test('a project forecast counts advances once, keeps estimates and replaces them with final costs', () => {
  const valid = HomePlanSchema.parse(plan)
  const totals = planTotals(valid.items)
  assert.deepEqual(totals, { estimate: 42500, spent: 10000, forecast: 42500, unpriced: 0, wishes: 0, wishEstimate: 0, unpricedWishes: 0 })
  const finished = planTotals([paint, { ...installation, status: 'done', spentCents: 40000 }])
  assert.equal(finished.forecast, 52500)
  assert.equal(valid.limitCents! - finished.forecast, -2500)
  assert.equal(finished.estimate, totals.estimate)
  assert.equal(planTotals([{ ...installation, spentCents: 42000 }]).forecast, 42000)
  assert.equal(planTotals([{ ...installation, status: 'done', spentCents: 20 }]).forecast, 20)
})

test('wishlist amounts never enter committed costs and unknown prices are different from free items', () => {
  const totals = planTotals([{ ...paint, status: 'wish' }, { ...paint, status: 'wish', unitCents: null },
    { ...installation, unitCents: null }, { ...paint, unitCents: 0 }, { ...paint, status: 'done', spentCents: 0, unitCents: null }])
  assert.deepEqual(totals, { estimate: 0, spent: 10000, forecast: 10000, unpriced: 1, wishes: 2, wishEstimate: 12500, unpricedWishes: 1 })
  assert.equal(lineEstimate({ quantityMillis: 1000, unitCents: null }), null)
  assert.equal(lineEstimate({ quantityMillis: 1500, unitCents: 101 }), 152)
  assert.equal(lineEstimate({ quantityMillis: 1000, unitCents: maxPlanCents }), maxPlanCents)
  assert.ok(HomePlanSchema.safeParse({ ...plan, limitCents: 0 }).success)
})

test('planning rejects malformed entries, duplicate IDs, unsafe values and non-web supplier links', () => {
  for (const patch of [
    { name: '  ' }, { name: 'X'.repeat(121) }, { quantityMillis: 0 }, { quantityMillis: 1.1 }, { unitCents: -1 },
    { quantityMillis: 1001, unitCents: maxPlanCents }, { status: 'wish', spentCents: 0 }, { status: 'done' },
    { unit: 'unknown' }, { link: 'javascript:alert(0)' }, { link: 'https://user:pass@example.test' },
    { link: '//example.test' }, { link: 'https:example.test' }, { link: 'http://' },
    { model: { levelId: null, assetId: '' } }, { forecast: 0 },
  ]) assert.equal(PlanItemSchema.safeParse({ ...paint, ...patch }).success, false, JSON.stringify(patch))
  for (const patch of [
    { currency: 'unknown' }, { limitCents: -1 }, { items: [paint, paint] },
    { items: Array.from({ length: maxPlanItems + 1 }, (_, i) => ({ ...paint, id: String(i) })) },
  ]) assert.equal(HomePlanSchema.safeParse({ ...plan, ...patch }).success, false)
  assert.equal(PlanItemSchema.parse({ ...paint, link: ' https://example.test/paint?q=10 ' }).link, 'https://example.test/paint?q=10')
})
